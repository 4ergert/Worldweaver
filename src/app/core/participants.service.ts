import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface Participant {
  id: string;
  name: string;
}

export type ParticipantConnection = 'connecting' | 'connected' | 'disconnected';

export interface ParticipantObserver {
  onParticipants(participants: Participant[]): void;
  onConnection(status: ParticipantConnection): void;
  onError(error: unknown): void;
}

@Injectable({ providedIn: 'root' })
export class ParticipantsService {
  private readonly client = inject(SupabaseService).client;

  async watch(roomCode: string, observer: ParticipantObserver): Promise<() => void> {
    const { data: roomId, error } = await this.client.rpc('get_dm_room_id', {
      room_code: roomCode,
    });
    if (error) throw error;
    if (
      typeof roomId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(roomId)
    ) {
      throw new Error('Ungültige Raum-ID vom Server.');
    }
    await this.client.realtime.setAuth();

    let closed = false;
    let requestId = 0;
    const refresh = async (): Promise<void> => {
      const currentRequest = ++requestId;
      try {
        const { data, error: queryError } = await this.client
          .from('game_room_members')
          .select('user_id, display_name')
          .eq('room_id', roomId)
          .order('joined_at');
        if (queryError) throw queryError;
        if (
          !Array.isArray(data) ||
          data.some(
            (row) => typeof row.user_id !== 'string' || typeof row.display_name !== 'string',
          )
        ) {
          throw new Error('Ungültige Teilnehmerdaten vom Server.');
        }
        if (!closed && currentRequest === requestId) {
          observer.onParticipants(data.map((row) => ({ id: row.user_id, name: row.display_name })));
        }
      } catch (refreshError) {
        if (!closed && currentRequest === requestId) observer.onError(refreshError);
      }
    };

    observer.onConnection('connecting');
    const channel = this.client
      .channel(`participants:${roomId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'game_room_members',
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void refresh();
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'game_room_members',
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void refresh();
        },
      )
      .subscribe((status, subscriptionError) => {
        if (closed) return;
        if (status === 'SUBSCRIBED') {
          observer.onConnection('connected');
          void refresh();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          if (subscriptionError)
            console.error('Realtime-Verbindung fehlgeschlagen:', subscriptionError);
          observer.onConnection('disconnected');
        }
      });

    void refresh();
    return () => {
      closed = true;
      void this.client
        .removeChannel(channel)
        .then((result) => {
          if (result !== 'ok')
            console.error('Realtime-Kanal konnte nicht geschlossen werden:', result);
        })
        .catch((error) => console.error('Realtime-Kanal konnte nicht geschlossen werden:', error));
    };
  }
}

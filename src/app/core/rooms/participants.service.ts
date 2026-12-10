import { Injectable, inject } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { SupabaseService } from '../auth/supabase.service';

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

export interface MembershipObserver {
  onActive(): void;
  onRemoved(): void;
  onConnection(status: ParticipantConnection): void;
  onError(error: unknown): void;
}

export interface PresenceObserver {
  onPlayers(userIds: string[]): void;
  onConnection(status: ParticipantConnection): void;
  onError(error: unknown): void;
}

@Injectable({ providedIn: 'root' })
export class ParticipantsService {
  private readonly client = inject(SupabaseService).client;
  private nextChannelId = 0;

  async remove(roomCode: string, participantId: string): Promise<void> {
    const { error } = await this.client.rpc('remove_game_room_member', {
      room_code: roomCode,
      member_id: participantId,
    });
    if (error) throw error;
  }

  private closeChannel(channel: RealtimeChannel): void {
    void this.client
      .removeChannel(channel)
      .then((result) => {
        if (result !== 'ok')
          console.error('Realtime-Kanal konnte nicht geschlossen werden:', result);
      })
      .catch((error) => console.error('Realtime-Kanal konnte nicht geschlossen werden:', error));
  }

  async watchPresence(roomCode: string, observer: PresenceObserver): Promise<() => void> {
    await this.client.realtime.setAuth();
    let closed = false;
    let subscribed = false;
    observer.onConnection('connecting');
    const channel = this.client.channel(`room-presence:${roomCode}`, {
      config: { private: true },
    });
    channel
      .on('presence', { event: 'sync' }, () => {
        if (closed || !subscribed) return;
        const state = channel.presenceState<{ userId: string }>();
        const users = Object.values(state)
          .flat()
          .map((presence) => presence.userId)
          .filter((userId): userId is string => typeof userId === 'string');
        observer.onPlayers(users);
        observer.onConnection('connected');
      })
      .subscribe((status, error) => {
        if (closed) return;
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          observer.onConnection('connecting');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          subscribed = false;
          if (error) console.error('Online-Status konnte nicht verbunden werden:', error);
          observer.onConnection('disconnected');
        }
      });
    return () => {
      closed = true;
      this.closeChannel(channel);
    };
  }

  async trackPresence(
    roomCode: string,
    observer: Pick<PresenceObserver, 'onConnection' | 'onError'>,
  ): Promise<() => void> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('Keine Spielersitzung vorhanden.');
    const userId = data.session.user.id;
    await this.client.realtime.setAuth();
    let closed = false;
    let subscriptionVersion = 0;
    observer.onConnection('connecting');
    const channel = this.client.channel(`room-presence:${roomCode}`, {
      config: { private: true, presence: { enabled: true } },
    });
    channel.subscribe((status, subscriptionError) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') {
        const version = ++subscriptionVersion;
        void channel
          .track({ userId })
          .then((result) => {
            if (closed || version !== subscriptionVersion) return;
            if (result !== 'ok') {
              observer.onError(new Error(`Online-Status konnte nicht gemeldet werden: ${result}`));
            } else {
              observer.onConnection('connected');
            }
          })
          .catch((trackError) => {
            if (!closed && version === subscriptionVersion) observer.onError(trackError);
          });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        subscriptionVersion++;
        if (subscriptionError)
          console.error('Online-Status konnte nicht verbunden werden:', subscriptionError);
        observer.onConnection('disconnected');
      }
    });
    return () => {
      closed = true;
      this.closeChannel(channel);
    };
  }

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
          .is('removed_at', null)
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
      .channel(`participants:${roomId}:${++this.nextChannelId}`)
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
      this.closeChannel(channel);
    };
  }

  async watchMembership(roomCode: string, observer: MembershipObserver): Promise<() => void> {
    const { data: sessionData, error: sessionError } = await this.client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) throw new Error('Keine Spielersitzung vorhanden.');
    const userId = sessionData.session.user.id;
    await this.client.realtime.setAuth();

    let closed = false;
    let requestId = 0;
    const refresh = async (): Promise<void> => {
      const currentRequest = ++requestId;
      try {
        const { data, error } = await this.client.rpc('is_active_game_room_member', {
          room_code: roomCode,
        });
        if (error) throw error;
        if (typeof data !== 'boolean') throw new Error('Ungültiger Mitgliedschaftsstatus.');
        if (!closed && currentRequest === requestId) {
          if (data) observer.onActive();
          else observer.onRemoved();
        }
      } catch (error) {
        if (!closed && currentRequest === requestId) observer.onError(error);
      }
    };

    observer.onConnection('connecting');
    const channel = this.client
      .channel(`membership:${userId}:${++this.nextChannelId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'game_room_members',
          filter: `user_id=eq.${userId}`,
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
      this.closeChannel(channel);
    };
  }
}

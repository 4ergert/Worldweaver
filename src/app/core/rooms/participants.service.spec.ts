import { TestBed } from '@angular/core/testing';
import { ParticipantsService } from './participants.service';
import { SupabaseService } from '../auth/supabase.service';

describe('ParticipantsService', () => {
  const roomId = 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f';
  const rpc = vi.fn();
  const setAuth = vi.fn();
  const order = vi.fn();
  const is = vi.fn(() => ({ order }));
  const eq = vi.fn(() => ({ is }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const on = vi.fn();
  const subscribe = vi.fn();
  const presenceState = vi.fn();
  const track = vi.fn();
  const channel = { on, subscribe, presenceState, track };
  const makeChannel = vi.fn(() => channel);
  const removeChannel = vi.fn();
  const getSession = vi.fn();
  const observer = {
    onParticipants: vi.fn(),
    onConnection: vi.fn(),
    onError: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    rpc.mockResolvedValue({ data: roomId, error: null });
    setAuth.mockResolvedValue(undefined);
    on.mockReturnValue(channel);
    subscribe.mockReturnValue(channel);
    order.mockResolvedValue({ data: [], error: null });
    presenceState.mockReturnValue({});
    track.mockResolvedValue('ok');
    removeChannel.mockResolvedValue('ok');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseService,
          useValue: {
            client: {
              rpc,
              realtime: { setAuth },
              auth: { getSession },
              from,
              channel: makeChannel,
              removeChannel,
            },
          },
        },
      ],
    });
  });

  it('initialisiert Realtime mit der Sitzung und aktualisiert nach Beitritten', async () => {
    const stop = await TestBed.inject(ParticipantsService).watch('A1B2C3D4E5', observer);
    expect(setAuth).toHaveBeenCalledOnce();
    expect(on).toHaveBeenCalledTimes(2);
    expect(on.mock.calls[0][1].filter).toBe(`room_id=eq.${roomId}`);
    expect(is).toHaveBeenCalledWith('removed_at', null);
    expect(observer.onConnection).toHaveBeenCalledWith('connecting');

    order.mockResolvedValue({ data: [{ user_id: 'p1', display_name: 'Ada' }], error: null });
    subscribe.mock.calls[0][0]('SUBSCRIBED');
    await vi.waitFor(() => {
      expect(observer.onParticipants).toHaveBeenLastCalledWith([{ id: 'p1', name: 'Ada' }]);
    });

    order.mockResolvedValue({ data: [{ user_id: 'p2', display_name: 'Bela' }], error: null });
    on.mock.calls[0][2]();
    await vi.waitFor(() => {
      expect(observer.onParticipants).toHaveBeenLastCalledWith([{ id: 'p2', name: 'Bela' }]);
    });
    stop();
    expect(removeChannel).toHaveBeenCalledWith(channel);
  });

  it('entfernt nur den angegebenen Teilnehmer aus dem gewählten Raum', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await TestBed.inject(ParticipantsService).remove('A1B2C3D4E5', 'player-1');
    expect(rpc).toHaveBeenCalledWith('remove_game_room_member', {
      room_code: 'A1B2C3D4E5',
      member_id: 'player-1',
    });
  });

  it('meldet eine entfernte Mitgliedschaft nach einem Update', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'player-1' } } }, error: null });
    rpc.mockResolvedValue({ data: true, error: null });
    const membership = {
      onActive: vi.fn(),
      onRemoved: vi.fn(),
      onConnection: vi.fn(),
      onError: vi.fn(),
    };
    const stop = await TestBed.inject(ParticipantsService).watchMembership(
      'A1B2C3D4E5',
      membership,
    );
    await vi.waitFor(() => expect(membership.onActive).toHaveBeenCalled());
    expect(on.mock.calls[0][1].filter).toBe('user_id=eq.player-1');
    rpc.mockResolvedValue({ data: false, error: null });
    on.mock.calls[0][2]();
    await vi.waitFor(() => expect(membership.onRemoved).toHaveBeenCalledOnce());
    stop();
    expect(removeChannel).toHaveBeenCalledWith(channel);
  });

  it('meldet einen Authentifizierungsfehler, ohne ein Abo anzulegen', async () => {
    setAuth.mockRejectedValue(new Error('Realtime-Authentifizierung fehlgeschlagen'));
    await expect(TestBed.inject(ParticipantsService).watch('A1B2C3D4E5', observer)).rejects.toThrow(
      'Realtime-Authentifizierung fehlgeschlagen',
    );
    expect(makeChannel).not.toHaveBeenCalled();
  });

  it('synchronisiert die Anwesenheit mehrerer Sitzungen und meldet Verbindungsfehler', async () => {
    const presence = { onPlayers: vi.fn(), onConnection: vi.fn(), onError: vi.fn() };
    const stop = await TestBed.inject(ParticipantsService).watchPresence('A1B2C3D4E5', presence);
    expect(makeChannel).toHaveBeenCalledWith('room-presence:A1B2C3D4E5', {
      config: { private: true },
    });
    presenceState.mockReturnValue({
      first: [{ userId: 'player-1' }, { userId: 'player-1' }],
      second: [{ userId: 'player-2' }],
    });
    subscribe.mock.calls[0][0]('SUBSCRIBED');
    on.mock.calls[0][2]();
    expect(presence.onPlayers).toHaveBeenLastCalledWith(['player-1', 'player-1', 'player-2']);
    expect(presence.onConnection).toHaveBeenLastCalledWith('connected');
    subscribe.mock.calls[0][0]('CHANNEL_ERROR');
    on.mock.calls[0][2]();
    expect(presence.onConnection).toHaveBeenLastCalledWith('disconnected');
    stop();
    expect(removeChannel).toHaveBeenCalledWith(channel);
  });

  it('meldet die Spielersitzung bei jedem Verbindungsaufbau und beendet die Anwesenheit', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'player-1' } } }, error: null });
    const presence = { onConnection: vi.fn(), onError: vi.fn() };
    const stop = await TestBed.inject(ParticipantsService).trackPresence('A1B2C3D4E5', presence);
    expect(makeChannel).toHaveBeenCalledWith('room-presence:A1B2C3D4E5', {
      config: { private: true, presence: { enabled: true } },
    });
    subscribe.mock.calls[0][0]('SUBSCRIBED');
    await vi.waitFor(() => expect(presence.onConnection).toHaveBeenLastCalledWith('connected'));
    expect(track).toHaveBeenCalledWith({ userId: 'player-1' });
    subscribe.mock.calls[0][0]('TIMED_OUT');
    expect(presence.onConnection).toHaveBeenLastCalledWith('disconnected');
    subscribe.mock.calls[0][0]('SUBSCRIBED');
    await vi.waitFor(() => expect(track).toHaveBeenCalledTimes(2));
    stop();
    expect(removeChannel).toHaveBeenCalledWith(channel);
  });

  it('meldet fehlgeschlagenes Presence-Tracking als Fehler', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'player-1' } } }, error: null });
    track.mockResolvedValue('error');
    const presence = { onConnection: vi.fn(), onError: vi.fn() };
    await TestBed.inject(ParticipantsService).trackPresence('A1B2C3D4E5', presence);
    subscribe.mock.calls[0][0]('SUBSCRIBED');
    await vi.waitFor(() => expect(presence.onError).toHaveBeenCalledOnce());
    expect(presence.onConnection).not.toHaveBeenCalledWith('connected');
  });
});

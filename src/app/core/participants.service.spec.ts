import { TestBed } from '@angular/core/testing';
import { ParticipantsService } from './participants.service';
import { SupabaseService } from './supabase.service';

describe('ParticipantsService', () => {
  const roomId = 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f';
  const rpc = vi.fn();
  const setAuth = vi.fn();
  const order = vi.fn();
  const eq = vi.fn(() => ({ order }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const on = vi.fn();
  const subscribe = vi.fn();
  const channel = { on, subscribe };
  const makeChannel = vi.fn(() => channel);
  const removeChannel = vi.fn();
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
    removeChannel.mockResolvedValue('ok');
    TestBed.configureTestingModule({
      providers: [{
        provide: SupabaseService,
        useValue: { client: { rpc, realtime: { setAuth }, from, channel: makeChannel, removeChannel } },
      }],
    });
  });

  it('initialisiert Realtime mit der Sitzung und aktualisiert nach Beitritten', async () => {
    const stop = await TestBed.inject(ParticipantsService).watch('A1B2C3D4E5', observer);
    expect(setAuth).toHaveBeenCalledOnce();
    expect(on).toHaveBeenCalledTimes(2);
    expect(on.mock.calls[0][1].filter).toBe(`room_id=eq.${roomId}`);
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

  it('meldet einen Authentifizierungsfehler, ohne ein Abo anzulegen', async () => {
    setAuth.mockRejectedValue(new Error('Realtime-Authentifizierung fehlgeschlagen'));
    await expect(TestBed.inject(ParticipantsService).watch('A1B2C3D4E5', observer))
      .rejects.toThrow('Realtime-Authentifizierung fehlgeschlagen');
    expect(makeChannel).not.toHaveBeenCalled();
  });
});

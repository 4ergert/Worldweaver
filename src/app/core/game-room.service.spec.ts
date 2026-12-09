import { TestBed } from '@angular/core/testing';
import { GameRoomService } from './game-room.service';
import { SupabaseService } from './supabase.service';

describe('GameRoomService', () => {
  const getSession = vi.fn();
  const signInAnonymously = vi.fn();
  const rpc = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{
        provide: SupabaseService,
        useValue: { client: { auth: { getSession, signInAnonymously }, rpc } },
      }],
    });
  });

  it('meldet Gäste an und erstellt einen DM-Raum', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    signInAnonymously.mockResolvedValue({ data: { session: {} }, error: null });
    rpc.mockResolvedValue({ data: { code: 'A1B2C3D4E5', role: 'dm' }, error: null });

    await expect(TestBed.inject(GameRoomService).createRoom()).resolves.toEqual({
      code: 'A1B2C3D4E5', role: 'dm',
    });
    expect(signInAnonymously).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith('create_game_room');
  });

  it('verwendet die bestehende Sitzung und bereinigt Beitrittsdaten', async () => {
    getSession.mockResolvedValue({ data: { session: {} }, error: null });
    rpc.mockResolvedValue({
      data: { code: 'A1B2C3D4E5', role: 'player', displayName: 'Ada' }, error: null,
    });

    await TestBed.inject(GameRoomService).joinRoom(' a1b2c3d4e5 ', ' Ada ');
    expect(signInAnonymously).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith('join_game_room', {
      room_code: 'A1B2C3D4E5', player_name: 'Ada',
    });
  });

  it('gibt Serverfehler beim Beitritt weiter', async () => {
    getSession.mockResolvedValue({ data: { session: {} }, error: null });
    rpc.mockResolvedValue({ data: null, error: new Error('Room not found') });

    await expect(TestBed.inject(GameRoomService).joinRoom('A1B2C3D4E5', 'Ada'))
      .rejects.toThrow('Room not found');
  });

  it('verwirft eine unerwartete Rolle beim Wiederherstellen', async () => {
    getSession.mockResolvedValue({ data: { session: {} }, error: null });
    rpc.mockResolvedValue({
      data: { code: 'A1B2C3D4E5', role: 'player', displayName: 'Ada' }, error: null,
    });

    await expect(TestBed.inject(GameRoomService).restoreRoom('dm'))
      .rejects.toThrow('Unerwartete Raumrolle');
  });
});

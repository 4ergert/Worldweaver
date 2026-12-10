import { TestBed } from '@angular/core/testing';
import { GameRoomService } from './game-room.service';
import { SupabaseService } from '../auth/supabase.service';

describe('GameRoomService', () => {
  const getSession = vi.fn();
  const signInAnonymously = vi.fn();
  const rpc = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseService,
          useValue: { client: { auth: { getSession, signInAnonymously }, rpc } },
        },
      ],
    });
  });

  it('meldet Gäste an und erstellt einen DM-Raum', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    signInAnonymously.mockResolvedValue({ data: { session: {} }, error: null });
    rpc.mockResolvedValue({
      data: { code: 'A1B2C3D4E5', role: 'dm', name: 'Helden' },
      error: null,
    });

    await expect(TestBed.inject(GameRoomService).createRoom(' Helden ')).resolves.toEqual({
      code: 'A1B2C3D4E5',
      role: 'dm',
      name: 'Helden',
    });
    expect(signInAnonymously).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith('create_named_game_room', { group_name: 'Helden' });
  });

  it('verwendet die bestehende Sitzung und bereinigt Beitrittsdaten', async () => {
    getSession.mockResolvedValue({ data: { session: {} }, error: null });
    rpc.mockResolvedValue({
      data: { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' },
      error: null,
    });

    await TestBed.inject(GameRoomService).joinRoom(' a1b2c3d4e5 ', ' Ada ');
    expect(signInAnonymously).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith('join_game_room', {
      room_code: 'A1B2C3D4E5',
      player_name: 'Ada',
    });
  });

  it('gibt Serverfehler beim Beitritt weiter', async () => {
    getSession.mockResolvedValue({ data: { session: {} }, error: null });
    rpc.mockResolvedValue({ data: null, error: new Error('Room not found') });

    await expect(TestBed.inject(GameRoomService).joinRoom('A1B2C3D4E5', 'Ada')).rejects.toThrow(
      'Room not found',
    );
  });

  it('verwirft eine unerwartete Rolle in der Gruppenliste', async () => {
    getSession.mockResolvedValue({ data: { session: {} }, error: null });
    rpc.mockResolvedValue({
      data: [{ code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' }],
      error: null,
    });

    await expect(TestBed.inject(GameRoomService).listRooms('dm')).rejects.toThrow(
      'Unerwartete Raumrolle',
    );
  });

  it('stellt die gewählte Gruppe nur aus der berechtigten Liste wieder her', () => {
    const service = TestBed.inject(GameRoomService);
    const first = { code: 'A1B2C3D4E5', role: 'dm' as const, name: 'Helden' };
    const second = { code: 'F1E2D3C4B5', role: 'dm' as const, name: 'Magier' };
    service.rememberRoom(second);
    expect(service.selectedRoom('dm', [first, second])).toEqual(second);
    expect(service.selectedRoom('dm', [first])).toEqual(first);
    expect(service.selectedRoom('dm', [])).toBeNull();
    expect(service.selectedWorldRoom([first, second])).toEqual(second);
    expect(service.selectedWorldRoom([first])).toEqual(first);
  });

  it('lädt alle Gruppen der angefragten Rolle', async () => {
    getSession.mockResolvedValue({ data: { session: {} }, error: null });
    const groups = [
      { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' },
      { code: 'F1E2D3C4B5', role: 'player', name: 'Magier', displayName: 'Ada' },
    ];
    rpc.mockResolvedValue({ data: groups, error: null });
    await expect(TestBed.inject(GameRoomService).listRooms('player')).resolves.toEqual(groups);
    expect(rpc).toHaveBeenCalledWith('list_my_game_rooms', { requested_role: 'player' });
  });
});

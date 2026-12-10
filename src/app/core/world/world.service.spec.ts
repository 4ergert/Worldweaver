import { TestBed } from '@angular/core/testing';
import { SupabaseService } from '../auth/supabase.service';
import { WorldService } from './world.service';

describe('WorldService', () => {
  const roomId = 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f';
  const world = {
    roomId,
    name: 'Aventurien',
    description: 'Eine Welt',
    startLocation: 'Die kleine Taverne',
    campaignScene: 'tavern',
    sharedMapView: 'detail',
    sharedMapViewVersion: '1c2796b3-7168-4daf-a832-7cf8e8d9ea1b',
    revealedWaypoints: ['tavern'],
  };
  const rpc = vi.fn();
  const setAuth = vi.fn();
  const on = vi.fn();
  const subscribe = vi.fn();
  const channel = { on, subscribe };
  const makeChannel = vi.fn(() => channel);
  const removeChannel = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    rpc.mockResolvedValue({ data: world, error: null });
    setAuth.mockResolvedValue(undefined);
    on.mockReturnValue(channel);
    subscribe.mockReturnValue(channel);
    removeChannel.mockResolvedValue('ok');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseService,
          useValue: { client: { rpc, realtime: { setAuth }, channel: makeChannel, removeChannel } },
        },
      ],
    });
  });

  it('gibt einen Wegpunkt über die geschützte Funktion frei und prüft Weltdaten', async () => {
    const service = TestBed.inject(WorldService);
    await service.revealForestWaypoint('A1B2C3D4E5', 'forest_edge');
    expect(rpc).toHaveBeenCalledWith('reveal_forest_waypoint', {
      room_code: 'A1B2C3D4E5',
      target_waypoint: 'forest_edge',
    });
    rpc.mockResolvedValueOnce({ data: null, error: new Error('access denied') });
    await expect(service.revealForestWaypoint('A1B2C3D4E5', 'owl_bridge')).rejects.toThrow(
      'access denied',
    );
    for (const revealedWaypoints of [['tavern', 'invalid'], null]) {
      rpc.mockResolvedValueOnce({ data: { ...world, revealedWaypoints }, error: null });
      await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Weltdaten');
    }
  });

  it('deckt auch die Taverne zu und akzeptiert eine vollständig verdeckte Karte', async () => {
    const service = TestBed.inject(WorldService);
    await service.coverForestWaypoint('A1B2C3D4E5', 'tavern');
    expect(rpc).toHaveBeenCalledWith('cover_forest_waypoint', {
      room_code: 'A1B2C3D4E5',
      target_waypoint: 'tavern',
    });
    rpc.mockResolvedValueOnce({ data: { ...world, revealedWaypoints: [] }, error: null });
    await expect(service.load('A1B2C3D4E5')).resolves.toMatchObject({ revealedWaypoints: [] });
    rpc.mockResolvedValueOnce({ data: null, error: new Error('access denied') });
    await expect(service.coverForestWaypoint('A1B2C3D4E5', 'tavern')).rejects.toThrow(
      'access denied',
    );
  });

  it('speichert die gemeinsame Ansicht über die geschützte Funktion und meldet Fehler', async () => {
    const service = TestBed.inject(WorldService);
    await service.setSharedMapView('A1B2C3D4E5', 'region');
    expect(rpc).toHaveBeenCalledWith('set_shared_map_view', {
      room_code: 'A1B2C3D4E5',
      target_view: 'region',
    });
    rpc.mockResolvedValueOnce({ data: null, error: new Error('access denied') });
    await expect(service.setSharedMapView('A1B2C3D4E5', 'detail')).rejects.toThrow('access denied');
    rpc.mockResolvedValueOnce({ data: { ...world, sharedMapView: 'invalid' }, error: null });
    await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Weltdaten');
  });

  it('lädt und speichert Weltinformationen für den gewählten Raum', async () => {
    const service = TestBed.inject(WorldService);
    await expect(service.load('A1B2C3D4E5')).resolves.toEqual(world);
    await expect(service.save('A1B2C3D4E5', ' Aventurien ', 'Eine Welt')).resolves.toEqual(world);
    expect(rpc).toHaveBeenCalledWith('get_game_world', { room_code: 'A1B2C3D4E5' });
    expect(rpc).toHaveBeenCalledWith('update_game_world', {
      room_code: 'A1B2C3D4E5',
      world_name: 'Aventurien',
      world_description: 'Eine Welt',
    });
  });

  it('meldet verweigerten Zugriff und ungültige Weltdaten', async () => {
    const service = TestBed.inject(WorldService);
    rpc.mockResolvedValueOnce({ data: null, error: new Error('access denied') });
    await expect(service.load('A1B2C3D4E5')).rejects.toThrow('access denied');
    rpc.mockResolvedValueOnce({ data: { ...world, roomId: 'invalid' }, error: null });
    await expect(service.load('A1B2C3D4E5')).rejects.toThrow('Ungültige Weltdaten');
  });

  it('akzeptiert die neuen Kampagnenorte als gültigen Weltfortschritt', async () => {
    const service = TestBed.inject(WorldService);
    rpc.mockResolvedValueOnce({
      data: { ...world, campaignScene: 'campaign_ending' },
      error: null,
    });
    await expect(service.load('A1B2C3D4E5')).resolves.toMatchObject({
      campaignScene: 'campaign_ending',
    });
  });

  it('überwacht nur die gewählte Welt und beendet den Kanal', async () => {
    const observer = { onChange: vi.fn(), onConnection: vi.fn() };
    const stop = await TestBed.inject(WorldService).watch(roomId, observer);
    expect(on.mock.calls[0][1].filter).toBe(`room_id=eq.${roomId}`);
    subscribe.mock.calls[0][0]('SUBSCRIBED');
    expect(observer.onChange).toHaveBeenCalledOnce();
    on.mock.calls[0][2]();
    expect(observer.onChange).toHaveBeenCalledTimes(2);
    subscribe.mock.calls[0][0]('CHANNEL_ERROR');
    expect(observer.onConnection).toHaveBeenLastCalledWith('disconnected');
    stop();
    on.mock.calls[0][2]();
    expect(observer.onChange).toHaveBeenCalledTimes(2);
    expect(removeChannel).toHaveBeenCalledWith(channel);
  });
});

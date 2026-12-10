import { TestBed } from '@angular/core/testing';
import { MapTokensService } from '../../../core/map-tokens.service';
import { TokenMapView } from './token-map';

describe('Figuren auf der Karte', () => {
  const service = { load: vi.fn(), move: vi.fn(), watch: vi.fn() };
  const room = { code: 'A1B2C3D4E5', role: 'player' as const, name: 'Helden', displayName: 'Ada' };
  const figures = [
    { userId: 'user-1', name: 'Ada', x: 40, y: 60 },
    { userId: 'user-2', name: 'Bela', x: 65, y: 70 },
  ];

  beforeEach(() => {
    vi.resetAllMocks();
    service.load.mockResolvedValue(figures);
    service.move.mockResolvedValue(undefined);
    service.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        observer.onConnection('connected');
        observer.onChange();
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [TokenMapView],
      providers: [{ provide: MapTokensService, useValue: service }],
    });
  });

  function create(role: 'player' | 'dm' = 'player') {
    const fixture = TestBed.createComponent(TokenMapView);
    fixture.componentRef.setInput(
      'room',
      role === 'player' ? room : { code: room.code, role: 'dm', name: room.name },
    );
    fixture.componentRef.setInput('roomId', 'room-1');
    fixture.componentRef.setInput('userId', 'user-1');
    fixture.componentRef.setInput('map', 'tavern');
    fixture.detectChanges();
    return fixture;
  }

  it('erlaubt Spielern nur die eigene Figur per Tastatur zu bewegen', async () => {
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    const buttons = fixture.nativeElement.querySelectorAll(
      '.token',
    ) as NodeListOf<HTMLButtonElement>;
    expect(buttons[0].disabled).toBe(false);
    expect(buttons[1].disabled).toBe(true);
    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true }));
    await vi.waitFor(() =>
      expect(service.move).toHaveBeenCalledWith(room.code, 'tavern', 'user-1', 45, 60),
    );
    expect(service.move).toHaveBeenCalledTimes(1);
  });

  it('erlaubt der Spielleitung fremde Figuren auf der Hütte zu bewegen', async () => {
    const fixture = create('dm');
    fixture.componentRef.setInput('map', 'hut');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    const button = fixture.nativeElement.querySelectorAll('.token')[1] as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    await vi.waitFor(() =>
      expect(service.move).toHaveBeenCalledWith(room.code, 'hut', 'user-2', 65, 69),
    );
  });

  it.each([
    'forest_edge',
    'forest_encounter',
    'forest_fork',
    'owl_bridge',
    'glow_mushrooms',
  ] as const)('speichert Figurenpositionen für die gewählte Szenenkarte %s', async (map) => {
    const fixture = create();
    fixture.componentRef.setInput('map', map);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    const button = fixture.nativeElement.querySelector('.token') as HTMLButtonElement;
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await vi.waitFor(() =>
      expect(service.move).toHaveBeenCalledWith(room.code, map, 'user-1', 41, 60),
    );
    expect(service.load).toHaveBeenCalledWith('room-1', map);
  });

  it('speichert eine gezogene Figur innerhalb der Kartengrenzen', async () => {
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.token')).not.toBeNull();
    });
    const button = fixture.nativeElement.querySelector('.token') as HTMLButtonElement;
    const surface = fixture.nativeElement.querySelector('.map-surface') as HTMLElement;
    button.setPointerCapture = vi.fn();
    vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 100,
      width: 400,
      height: 200,
      right: 500,
      bottom: 300,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });
    const pointer = (type: string, x: number, y: number) => {
      const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        isPrimary: { value: true },
      });
      button.dispatchEvent(event);
    };
    pointer('pointerdown', 260, 220);
    pointer('pointermove', 900, 0);
    fixture.detectChanges();
    expect(button.style.left).toBe('95%');
    expect(button.style.top).toBe('5%');
    pointer('pointerup', 900, 0);
    await vi.waitFor(() =>
      expect(service.move).toHaveBeenCalledWith(room.code, 'tavern', 'user-1', 95, 5),
    );
  });

  it('aktualisiert Figuren nach Realtime-Änderungen und meldet Speicherfehler', async () => {
    let update: (() => void) | undefined;
    service.watch.mockImplementation(async (_id: string, observer: { onChange(): void }) => {
      update = observer.onChange;
      return () => {};
    });
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(2);
    });
    service.load.mockResolvedValue([{ ...figures[0], x: 75 }]);
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.token').style.left).toBe('75%');
    });
    service.move.mockRejectedValue(new Error('access denied'));
    fixture.nativeElement
      .querySelector('.token')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        'Figurenposition konnte nicht gespeichert werden',
      );
    });
  });

  it('verwirft verspätete Figuren einer zuvor angezeigten Karte', async () => {
    let resolveTavern: ((value: typeof figures) => void) | undefined;
    service.load.mockImplementation((_roomId: string, map: string) =>
      map === 'tavern'
        ? new Promise((resolve) => {
            resolveTavern = resolve;
          })
        : Promise.resolve([{ ...figures[1], name: 'Hütte' }]),
    );
    const fixture = create();
    await vi.waitFor(() => expect(resolveTavern).toBeDefined());
    fixture.componentRef.setInput('map', 'hut');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.token')?.textContent).toContain('Hütte');
    });
    resolveTavern?.(figures);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.token')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).not.toContain('Ada');
  });
});

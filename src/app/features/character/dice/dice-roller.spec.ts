import { TestBed } from '@angular/core/testing';
import { DiceRollService, DiceState } from '../../../core/gameplay/dice-roll.service';
import { DiceRoller } from './dice-roller';

describe('Gemeinsamer Würfel', () => {
  const service = { load: vi.fn(), watch: vi.fn(), roll: vi.fn() };
  const roomId = 'room-1';
  const id = (n: number) => `1c2796b3-7168-4daf-a832-7cf8e8d9ea${String(n).padStart(2, '0')}`;
  const rolled = (n: number, playerName: string, sides: number, value: number) => ({
    id: id(n),
    playerName,
    sides,
    value,
  });
  let update: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    // Ohne Animation, damit das Ergebnis sofort liegt
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    update = undefined;
    service.load.mockResolvedValue({ roomId, roll: null });
    service.roll.mockResolvedValue(undefined);
    service.watch.mockImplementation(
      async (
        _id: string,
        observer: {
          onChange(): void;
          onConnection(status: string): void;
        },
      ) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [DiceRoller],
      providers: [{ provide: DiceRollService, useValue: service }],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  function create(mode: 'player' | 'view') {
    const fixture = TestBed.createComponent(DiceRoller);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    return fixture;
  }

  it('sendet den gewählten Würfel an den Server und zeigt das gemeinsame Ergebnis', async () => {
    const fixture = create('player');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Noch kein Wurf');
    });
    const chips = Array.from(fixture.nativeElement.querySelectorAll('.chip')) as HTMLButtonElement[];
    expect(chips.map((chip) => chip.textContent?.trim())).toEqual(['W4', 'W6', 'W8', 'W10', 'W12', 'W20']);
    const w6 = chips.find((chip) => chip.textContent?.trim() === 'W6');
    w6?.click();
    fixture.detectChanges();
    expect(w6?.getAttribute('aria-pressed')).toBe('true');
    service.load.mockResolvedValue({ roomId, roll: rolled(1, 'Ada', 6, 4) });
    fixture.nativeElement.querySelector('.plate').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Ada · W6: 4');
    });
    expect(service.roll).toHaveBeenCalledWith('A1B2C3D4E5', 6);
  });

  it('zeigt das Ergebnis erst, wenn der Würfel liegt, und legt die gewürfelte Zahl nach oben', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const fixture = create('player');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Noch kein Wurf');
    });
    service.load.mockResolvedValue({ roomId, roll: rolled(1, 'Ada', 20, 13) });
    fixture.nativeElement.querySelector('.plate').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Der Würfel rollt');
    });
    expect(fixture.nativeElement.textContent).not.toContain('W20: 13');
    expect(fixture.nativeElement.querySelector('.stage.rolling')).not.toBeNull();

    let now = performance.now();
    for (let guard = 0; guard < 400 && frames.length; guard++) {
      now += 50;
      frames.splice(0).forEach((callback) => callback(now));
      fixture.detectChanges();
      if (fixture.nativeElement.textContent.includes('W20: 13')) break;
    }
    expect(fixture.nativeElement.textContent).toContain('Ada · W20: 13');
    const won = fixture.nativeElement.querySelector('.face.win .num');
    expect(won?.textContent?.trim()).toBe('13');
    expect(fixture.nativeElement.querySelector('.stage.rolling')).toBeNull();
  });

  it('lässt den Würfel auch bei Würfen anderer Spieler landen', async () => {
    const fixture = create('player');
    await vi.waitFor(() => expect(update).toBeDefined());
    service.load.mockResolvedValue({ roomId, roll: rolled(2, 'Bela', 12, 9) });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Bela · W12: 9');
    });
    expect(fixture.nativeElement.querySelector('.face.win .num')?.textContent?.trim()).toBe('9');
  });

  it('aktualisiert den letzten Wurf für lesende Ansichten', async () => {
    const fixture = create('view');
    await vi.waitFor(() => expect(update).toBeDefined());
    service.load.mockResolvedValue({ roomId, roll: rolled(3, 'Bela', 20, 18) });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Bela · W20: 18');
    });
    expect(fixture.nativeElement.querySelector('.chip')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-d20-die')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Würfeln');
    service.load.mockResolvedValue({ roomId, roll: null });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Noch kein Wurf');
    });
  });

  it('verwirft verspätete Daten nach einem Gruppenwechsel', async () => {
    let resolveOld: ((value: DiceState) => void) | undefined;
    service.load.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((resolve) => {
            resolveOld = resolve;
          })
        : Promise.resolve({ roomId: 'room-2', roll: rolled(4, 'Bela', 4, 2) }),
    );
    const fixture = create('view');
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Bela · W4: 2');
    });
    resolveOld?.({ roomId, roll: rolled(5, 'Ada', 20, 1) } as DiceState);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Ada');
  });

  it('verwirft ältere Antworten bei schnellen gemeinsamen Würfen', async () => {
    const fixture = create('view');
    await vi.waitFor(() => expect(update).toBeDefined());
    let resolveOld: ((value: DiceState) => void) | undefined;
    service.load
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOld = resolve;
          }),
      )
      .mockResolvedValueOnce({ roomId, roll: rolled(6, 'Bela', 6, 5) });
    update?.();
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Bela · W6: 5');
    });
    resolveOld?.({ roomId, roll: rolled(7, 'Ada', 20, 1) } as DiceState);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Ada');
  });

  it('meldet eine unterbrochene Verbindung und verbindet erneut', async () => {
    service.watch.mockImplementationOnce(
      async (
        _id: string,
        observer: {
          onConnection(status: string): void;
        },
      ) => {
        observer.onConnection('disconnected');
        return () => {};
      },
    );
    const fixture = create('view');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('nicht automatisch aktualisiert');
    });
    fixture.nativeElement.querySelector('button').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('nicht automatisch aktualisiert');
      expect(fixture.nativeElement.textContent).toContain('Noch kein Wurf');
    });
    expect(service.watch).toHaveBeenCalledTimes(2);
  });

  it('meldet einen fehlgeschlagenen Wurf ohne ein Ergebnis vorzutäuschen', async () => {
    service.roll.mockRejectedValue(new Error('access denied'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fixture = create('player');
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.plate')?.disabled).toBe(false);
      });
      fixture.nativeElement.querySelector('.plate').click();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Würfelwurf ist fehlgeschlagen');
      });
      expect(fixture.nativeElement.textContent).toContain('Noch kein Wurf');
      expect(fixture.nativeElement.querySelector('.face.win')).toBeNull();
    } finally {
      log.mockRestore();
    }
  });
});

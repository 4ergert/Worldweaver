import { TestBed } from '@angular/core/testing';
import { DiceRollService, DiceState } from '../../../core/gameplay/dice-roll.service';
import { DiceRoller } from './dice-roller';

describe('Gemeinsamer Würfel', () => {
  const service = { load: vi.fn(), watch: vi.fn(), roll: vi.fn() };
  const roomId = 'room-1';
  let update: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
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
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    const option = Array.from(select.options).find((item) => item.textContent?.trim() === 'W6');
    if (!option) throw new Error('W6 fehlt');
    select.value = option.value;
    select.dispatchEvent(new Event('change'));
    service.load.mockResolvedValue({ roomId, roll: { playerName: 'Ada', sides: 6, value: 4 } });
    fixture.nativeElement.querySelector('button').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Ada · W6: 4');
    });
    expect(service.roll).toHaveBeenCalledWith('A1B2C3D4E5', 6);
  });

  it('aktualisiert den letzten Wurf für lesende Ansichten', async () => {
    const fixture = create('view');
    await vi.waitFor(() => expect(update).toBeDefined());
    service.load.mockResolvedValue({ roomId, roll: { playerName: 'Bela', sides: 20, value: 18 } });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Bela · W20: 18');
    });
    expect(fixture.nativeElement.querySelector('select')).toBeNull();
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
        : Promise.resolve({ roomId: 'room-2', roll: { playerName: 'Bela', sides: 4, value: 2 } }),
    );
    const fixture = create('view');
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Bela · W4: 2');
    });
    resolveOld?.({ roomId, roll: { playerName: 'Ada', sides: 20, value: 1 } });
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
      .mockResolvedValueOnce({ roomId, roll: { playerName: 'Bela', sides: 6, value: 5 } });
    update?.();
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Bela · W6: 5');
    });
    resolveOld?.({ roomId, roll: { playerName: 'Ada', sides: 20, value: 1 } });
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
        expect(fixture.nativeElement.querySelector('button')?.disabled).toBe(false);
      });
      fixture.nativeElement.querySelector('button').click();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Würfelwurf ist fehlgeschlagen');
      });
      expect(fixture.nativeElement.textContent).toContain('Noch kein Wurf');
    } finally {
      log.mockRestore();
    }
  });
});

import { TestBed } from '@angular/core/testing';
import { ForestForkService } from '../../../core/campaign/forest-fork.service';
import { ForestForkView } from './forest-fork';

describe('Weggabelung', () => {
  const service = { load: vi.fn(), watch: vi.fn(), select: vi.fn(), setHintVisible: vi.fn() };
  let update: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    update = undefined;
    service.load.mockResolvedValue({ selectedPath: null, hints: [] });
    service.select.mockResolvedValue(undefined);
    service.setHintVisible.mockResolvedValue(undefined);
    service.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [ForestForkView],
      providers: [{ provide: ForestForkService, useValue: service }],
    });
  });

  function create(mode: 'map' | 'dm') {
    const fixture = TestBed.createComponent(ForestForkView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.componentRef.setInput('roomId', 'room-1');
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    return fixture;
  }

  it('gibt einen Hinweis einzeln frei und kann ihn wieder verbergen', async () => {
    const fixture = create('dm');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Hinweis Schmaler Weg freigeben');
    });
    service.load.mockResolvedValue({
      selectedPath: null,
      hints: [{ path: 'narrow', text: 'Ein gefangenes Reh.' }],
    });
    fixture.nativeElement.querySelectorAll('li button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Hinweis Schmaler Weg verbergen');
    });
    expect(service.setHintVisible).toHaveBeenCalledWith('A1B2C3D4E5', 'narrow', true);
    expect(fixture.nativeElement.textContent).toContain('Hinweis Breiter Weg freigeben');
    service.load.mockResolvedValue({ selectedPath: null, hints: [] });
    fixture.nativeElement.querySelectorAll('li button')[1].click();
    await vi.waitFor(() =>
      expect(service.setHintVisible).toHaveBeenLastCalledWith('A1B2C3D4E5', 'narrow', false),
    );
  });

  it('aktualisiert gemeinsame Auswahl und freigegebene Hinweise über Realtime', async () => {
    const fixture = create('map');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Noch keine Hinweise aufgedeckt');
    });
    expect(fixture.nativeElement.textContent).not.toContain('Ein gefangenes Reh');
    service.load.mockResolvedValue({
      selectedPath: 'wide',
      hints: [{ path: 'narrow', text: 'Ein gefangenes Reh.' }],
    });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Gemeinsame Wahl: Breiter Weg');
      expect(fixture.nativeElement.textContent).toContain('Ein gefangenes Reh.');
    });
  });

  it('zeigt Fehler beim Speichern und behält die bestätigte Auswahl', async () => {
    service.select.mockRejectedValue(new Error('access denied'));
    const fixture = create('map');
    await vi.waitFor(() => expect(fixture.componentInstance.state()).not.toBeNull());
    await fixture.componentInstance.choose('wide');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Änderung konnte nicht gespeichert');
    expect(fixture.componentInstance.state()?.selectedPath).toBeNull();
  });

  it('verwirft verspätete Daten nach einem Gruppenwechsel', async () => {
    let resolveOld: ((value: { selectedPath: 'wide'; hints: [] }) => void) | undefined;
    service.load.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((resolve) => (resolveOld = resolve))
        : Promise.resolve({ selectedPath: 'narrow', hints: [] }),
    );
    const fixture = create('map');
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.componentRef.setInput('roomId', 'room-2');
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.state()?.selectedPath).toBe('narrow'));
    resolveOld?.({ selectedPath: 'wide', hints: [] });
    await fixture.whenStable();
    expect(fixture.componentInstance.state()?.selectedPath).toBe('narrow');
  });
});

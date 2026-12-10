import { TestBed } from '@angular/core/testing';
import { OwlBridgeService } from '../../../core/campaign/owl-bridge.service';
import { OwlBridgeView } from './owl-bridge';

describe('Eulenrätsel der Steinbrücke', () => {
  const service = { load: vi.fn(), watch: vi.fn(), setState: vi.fn() };
  let update: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    update = undefined;
    service.load.mockResolvedValue({ riddle: null, hint: null, open: false });
    service.setState.mockResolvedValue(undefined);
    service.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [OwlBridgeView],
      providers: [{ provide: OwlBridgeService, useValue: service }],
    });
  });

  function create(mode: 'map' | 'dm') {
    const fixture = TestBed.createComponent(OwlBridgeView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.componentRef.setInput('roomId', 'room-1');
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    return fixture;
  }

  it('schaltet Rätsel, Hinweis und Weg unabhängig voneinander', async () => {
    const fixture = create('dm');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Rätsel einblenden');
    });
    service.load.mockResolvedValue({ riddle: 'Ein Rätsel?', hint: null, open: false });
    fixture.nativeElement.querySelectorAll('.actions button')[0].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Rätsel ausblenden');
    });
    expect(service.setState).toHaveBeenCalledWith('A1B2C3D4E5', 'riddle', true);
    expect(fixture.nativeElement.textContent).toContain('Hinweis einblenden');
    expect(fixture.nativeElement.textContent).toContain('Weg freigeben');

    service.load.mockResolvedValue({ riddle: 'Ein Rätsel?', hint: 'Ein Hinweis.', open: false });
    fixture.nativeElement.querySelectorAll('.actions button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Hinweis ausblenden');
    });
    expect(service.setState).toHaveBeenCalledWith('A1B2C3D4E5', 'hint', true);
    service.load.mockResolvedValue({ riddle: 'Ein Rätsel?', hint: 'Ein Hinweis.', open: true });
    fixture.nativeElement.querySelectorAll('.actions button')[2].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Weg wieder schließen');
    });
    expect(service.setState).toHaveBeenCalledWith('A1B2C3D4E5', 'open', true);
    service.load.mockResolvedValue({ riddle: null, hint: 'Ein Hinweis.', open: true });
    fixture.nativeElement.querySelectorAll('.actions button')[0].click();
    await vi.waitFor(() =>
      expect(service.setState).toHaveBeenLastCalledWith('A1B2C3D4E5', 'riddle', false),
    );
  });

  it('zeigt nur freigegebene Texte und aktualisiert den Status über Realtime', async () => {
    const fixture = create('map');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('noch nicht freigegeben');
    });
    expect(fixture.nativeElement.querySelector('blockquote')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Hinweis der Eule');
    expect(fixture.nativeElement.querySelector('.actions')).toBeNull();
    service.load.mockResolvedValue({ riddle: 'Ein Rätsel?', hint: 'Ein Hinweis.', open: true });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('blockquote')?.textContent).toContain(
        'Ein Rätsel?',
      );
      expect(fixture.nativeElement.textContent).toContain('Ein Hinweis.');
      expect(fixture.nativeElement.textContent).toContain('ist freigegeben');
    });
    service.load.mockResolvedValue({ riddle: null, hint: null, open: false });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('blockquote')).toBeNull();
      expect(fixture.nativeElement.textContent).not.toContain('Ein Hinweis.');
    });
  });

  it('meldet einen fehlgeschlagenen Schreibzugriff ohne den Zustand vorzutäuschen', async () => {
    service.setState.mockRejectedValue(new Error('access denied'));
    const fixture = create('dm');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Weg freigeben');
    });
    fixture.nativeElement.querySelectorAll('.actions button')[2].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Änderung konnte nicht gespeichert');
    });
    expect(fixture.nativeElement.textContent).toContain('Weg freigeben');
  });

  it('verwirft verspätete Daten nach einem Gruppenwechsel', async () => {
    let resolveOld: ((value: { riddle: string; hint: null; open: true }) => void) | undefined;
    service.load.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((resolve) => (resolveOld = resolve))
        : Promise.resolve({ riddle: null, hint: null, open: false }),
    );
    const fixture = create('map');
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.componentRef.setInput('roomId', 'room-2');
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.state()?.open).toBe(false));
    resolveOld?.({ riddle: 'Altes Rätsel', hint: null, open: true });
    await fixture.whenStable();
    expect(fixture.componentInstance.state()).toEqual({ riddle: null, hint: null, open: false });
  });
});

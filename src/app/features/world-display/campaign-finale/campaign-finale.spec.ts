import { TestBed } from '@angular/core/testing';
import { CampaignFinaleService } from '../../../core/campaign/campaign-finale.service';
import { CampaignFinaleView } from './campaign-finale';

describe('Kampagnenabschluss', () => {
  const service = { load: vi.fn(), watch: vi.fn(), setVisible: vi.fn() };
  let update: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    update = undefined;
    service.load.mockResolvedValue({ text: null });
    service.setVisible.mockResolvedValue(undefined);
    service.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [CampaignFinaleView],
      providers: [{ provide: CampaignFinaleService, useValue: service }],
    });
  });

  function create(mode: 'map' | 'dm') {
    const fixture = TestBed.createComponent(CampaignFinaleView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.componentRef.setInput('roomId', 'room-1');
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    return fixture;
  }

  it('lässt die Spielleitung den Abschlusstext freigeben und wieder verbergen', async () => {
    const fixture = create('dm');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Abschlusstext einblenden');
    });
    service.load.mockResolvedValue({ text: 'Ein ruhiger Abend.' });
    fixture.nativeElement.querySelector('button').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Abschlusstext ausblenden');
    });
    expect(service.setVisible).toHaveBeenCalledWith('A1B2C3D4E5', true);
    service.load.mockResolvedValue({ text: null });
    fixture.nativeElement.querySelector('button').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Abschlusstext einblenden');
    });
    expect(service.setVisible).toHaveBeenLastCalledWith('A1B2C3D4E5', false);
  });

  it('synchronisiert die Freigabe und zeigt keine DM-Steuerung auf der gemeinsamen Karte', async () => {
    const fixture = create('map');
    await vi.waitFor(() => expect(service.load).toHaveBeenCalledWith('A1B2C3D4E5'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.finale')).toBeNull();
    service.load.mockResolvedValue({ text: 'Ein ruhiger Abend.' });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.finale')?.textContent).toContain(
        'Ein ruhiger Abend.',
      );
    });
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    service.load.mockResolvedValue({ text: null });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.finale')).toBeNull();
    });
  });

  it('meldet einen fehlgeschlagenen Schreibzugriff ohne die Freigabe vorzutäuschen', async () => {
    service.setVisible.mockRejectedValue(new Error('access denied'));
    const fixture = create('dm');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Abschlusstext einblenden');
    });
    fixture.nativeElement.querySelector('button').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Abschlusstext konnte nicht gespeichert');
    });
    expect(fixture.nativeElement.textContent).toContain('Abschlusstext einblenden');
  });

  it('verwirft verspätete Daten nach einem Gruppenwechsel', async () => {
    let resolveOld: ((value: { text: string }) => void) | undefined;
    service.load.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((resolve) => (resolveOld = resolve))
        : Promise.resolve({ text: null }),
    );
    const fixture = create('map');
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.componentRef.setInput('roomId', 'room-2');
    fixture.detectChanges();
    await vi.waitFor(() => expect(service.load).toHaveBeenCalledWith('F1E2D3C4B5'));
    resolveOld?.({ text: 'Abschluss der anderen Gruppe.' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Abschluss der anderen Gruppe');
  });
});

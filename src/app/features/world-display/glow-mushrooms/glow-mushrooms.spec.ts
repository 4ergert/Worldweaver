import { TestBed } from '@angular/core/testing';
import { GlowMushroomsService } from '../../../core/campaign/glow-mushrooms.service';
import { GlowMushroomsView } from './glow-mushrooms';

describe('Glühpilze', () => {
  const service = {
    load: vi.fn(),
    watch: vi.fn(),
    setCollected: vi.fn(),
    setThirdVisible: vi.fn(),
  };
  const first = { id: 1, visible: true, collected: false };
  const second = { id: 2, visible: true, collected: false };
  const third = { id: 3, visible: false, collected: false };
  let update: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    update = undefined;
    service.load.mockImplementation(async (_code: string, includeHidden: boolean) =>
      includeHidden ? [first, second, third] : [first, second],
    );
    service.setCollected.mockResolvedValue(undefined);
    service.setThirdVisible.mockResolvedValue(undefined);
    service.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [GlowMushroomsView],
      providers: [{ provide: GlowMushroomsService, useValue: service }],
    });
  });

  function create(mode: 'map' | 'dm') {
    const fixture = TestBed.createComponent(GlowMushroomsView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.componentRef.setInput('roomId', 'room-1');
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    return fixture;
  }

  it('blendet den dritten Pilz ein und legt nur auf DM-Anweisung einen Pilz zurück', async () => {
    const fixture = create('dm');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Pilz 3 einblenden');
    });
    service.load.mockResolvedValue([
      { ...first, collected: true },
      second,
      { ...third, visible: true },
    ]);
    fixture.nativeElement.querySelector('button').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Pilz 3 ausblenden');
      expect(fixture.nativeElement.textContent).toContain('Pilz 1 zurücklegen');
    });
    expect(service.setThirdVisible).toHaveBeenCalledWith('A1B2C3D4E5', true);
    service.load.mockResolvedValue([first, second, { ...third, visible: true }]);
    const restore = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Pilz 1 zurücklegen'));
    restore?.click();
    await vi.waitFor(() =>
      expect(service.setCollected).toHaveBeenCalledWith('A1B2C3D4E5', 1, false),
    );
  });

  it('synchronisiert Freigabe und Einsammeln und zeigt keine DM-Steuerung', async () => {
    const fixture = create('map');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('li')).toHaveLength(2);
    });
    expect(fixture.nativeElement.textContent).not.toContain('Pilz 3');
    expect(fixture.componentInstance.thirdVisible()).toBe(false);
    service.load.mockResolvedValue([
      { ...first, collected: true },
      second,
      { ...third, visible: true },
    ]);
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Pilz 1 · Eingesammelt');
      expect(fixture.nativeElement.querySelectorAll('li')).toHaveLength(3);
    });
    expect(fixture.componentInstance.thirdVisible()).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain('zurücklegen');
    expect(fixture.nativeElement.textContent).not.toContain('ausblenden');
    await fixture.componentInstance.collect(1);
    expect(service.setCollected).not.toHaveBeenCalled();
  });

  it('meldet einen fehlgeschlagenen Schreibzugriff ohne den Pilz als eingesammelt anzuzeigen', async () => {
    service.setCollected.mockRejectedValue(new Error('access denied'));
    const fixture = create('map');
    await vi.waitFor(() => expect(fixture.componentInstance.state()).not.toBeNull());
    await fixture.componentInstance.collect(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Änderung konnte nicht gespeichert');
    expect(fixture.componentInstance.state()?.[0].collected).toBe(false);
  });

  it('erklärt, dass zum Einsammeln ein eigener Charakter erforderlich ist', async () => {
    service.setCollected.mockRejectedValue({
      code: 'P0001', message: 'Active player character required',
    });
    const fixture = create('map');
    await vi.waitFor(() => expect(fixture.componentInstance.state()).not.toBeNull());
    await fixture.componentInstance.collect(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('benötigst du einen eigenen Charakter');
    expect(fixture.componentInstance.state()?.[0].collected).toBe(false);
  });

  it('verwirft verspätete Daten nach einem Gruppenwechsel', async () => {
    let resolveOld:
      ((value: { id: number; visible: boolean; collected: boolean }[]) => void) | undefined;
    service.load.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((resolve) => (resolveOld = resolve))
        : Promise.resolve([first, { ...second, collected: true }]),
    );
    const fixture = create('map');
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.componentRef.setInput('roomId', 'room-2');
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.state()?.[1].collected).toBe(true));
    resolveOld?.([first, second]);
    await fixture.whenStable();
    expect(fixture.componentInstance.state()?.[1].collected).toBe(true);
  });
});

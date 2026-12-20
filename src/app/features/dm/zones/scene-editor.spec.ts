import { TestBed } from '@angular/core/testing';
import { CoDmService } from '../../../core/campaign/co-dm.service';
import { SceneZonesService } from '../../../core/scene/scene-zones.service';
import { SceneEditor } from './scene-editor';

describe('Szenen-Editor Vollbild', () => {
  const service = { load: vi.fn() };
  const coDm = { suggestZone: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    service.load.mockResolvedValue({
      roomId: '11111111-1111-4111-8111-111111111111',
      zones: [],
      flags: [],
    });
    TestBed.configureTestingModule({
      imports: [SceneEditor],
      providers: [
        { provide: SceneZonesService, useValue: service },
        { provide: CoDmService, useValue: coDm },
      ],
    });
  });

  async function create() {
    const fixture = TestBed.createComponent(SceneEditor);
    fixture.componentRef.setInput('roomCode', 'ABCDEF0123');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('öffnet die Karte im Vollbild und beendet es über den Button und Escape', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;
    const stage = () => element.querySelector('.stage');
    expect(stage()?.classList.contains('full')).toBe(false);
    expect(element.querySelector('.exit')).toBeNull();

    const open = [...element.querySelectorAll<HTMLButtonElement>('.actions button')].find((button) =>
      button.textContent?.includes('Vollbild'),
    );
    open?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(stage()?.classList.contains('full')).toBe(true);

    element.querySelector<HTMLButtonElement>('.exit')?.click();
    fixture.detectChanges();
    expect(stage()?.classList.contains('full')).toBe(false);
    expect(element.querySelector('.exit')).toBeNull();

    open?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(stage()?.classList.contains('full')).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(stage()?.classList.contains('full')).toBe(false);
  });

  it('wechselt im Vollbild zwischen Zeichnen und Verschieben und zoomt nur in den Grenzen', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;
    [...element.querySelectorAll<HTMLButtonElement>('.actions button')]
      .find((button) => button.textContent?.includes('Vollbild'))
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const bar = (label: string) =>
      [...element.querySelectorAll<HTMLButtonElement>('.bar button')].find(
        (button) => button.textContent?.trim() === label || button.getAttribute('aria-label') === label,
      );
    const viewport = element.querySelector('.viewport');
    expect(viewport?.classList.contains('pan')).toBe(false);
    expect(bar('Verkleinern')?.disabled).toBe(true);

    bar('Verschieben')?.click();
    fixture.detectChanges();
    expect(viewport?.classList.contains('pan')).toBe(true);
    expect(bar('Verschieben')?.getAttribute('aria-pressed')).toBe('true');

    bar('Vergrößern')?.click();
    fixture.detectChanges();
    expect(bar('Verkleinern')?.disabled).toBe(false);
    for (let i = 0; i < 6; i++) bar('Vergrößern')?.click();
    fixture.detectChanges();
    expect(bar('Vergrößern')?.disabled).toBe(true);

    bar('Zeichnen')?.click();
    fixture.detectChanges();
    expect(viewport?.classList.contains('pan')).toBe(false);
  });

  it('legt den KI-Vorschlag als ungespeicherten Entwurf an', async () => {
    coDm.suggestZone.mockResolvedValue({
      name: 'Truhe',
      x: 30,
      y: 40,
      w: 10,
      h: 8,
      radius: 12,
      requiresItem: '',
      requiresFlag: '',
      setsFlag: 'chest_opened',
      successText: 'Die Truhe springt auf.',
      missingText: '',
      farText: '',
      doneText: '',
    });
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;
    const submit = () => {
      element.querySelector<HTMLFormElement>('.ai form')?.dispatchEvent(new Event('submit'));
      return fixture.whenStable().then(() => fixture.detectChanges());
    };

    await submit();
    expect(element.querySelector('.ai .error')?.textContent).toContain('Zugangsschlüssel');
    expect(coDm.suggestZone).not.toHaveBeenCalled();

    const key = element.querySelector<HTMLInputElement>('#zone-ai-key');
    if (!key) throw new Error('Schlüsselfeld fehlt');
    key.value = 'local-key';
    key.dispatchEvent(new Event('input'));
    await submit();

    expect(coDm.suggestZone).toHaveBeenCalledWith('ABCDEF0123', 'tavern', '', [], 'local-key');
    expect(element.querySelector<HTMLInputElement>('#zone-name')?.value).toBe('Truhe');
    expect(element.querySelector('.zone .label')?.textContent).toBe('Truhe');
    expect(element.querySelector('.editor h3')?.textContent).toBe('Neue Zone');
  });
});

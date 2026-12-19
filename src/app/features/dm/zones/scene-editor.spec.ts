import { TestBed } from '@angular/core/testing';
import { SceneZonesService } from '../../../core/scene/scene-zones.service';
import { SceneEditor } from './scene-editor';

describe('Szenen-Editor Vollbild', () => {
  const service = { load: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    service.load.mockResolvedValue({
      roomId: '11111111-1111-4111-8111-111111111111',
      zones: [],
      flags: [],
    });
    TestBed.configureTestingModule({
      imports: [SceneEditor],
      providers: [{ provide: SceneZonesService, useValue: service }],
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
});

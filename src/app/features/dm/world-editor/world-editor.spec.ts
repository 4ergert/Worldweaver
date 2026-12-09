import { TestBed } from '@angular/core/testing';
import { WorldService } from '../../../core/world.service';
import { WorldEditor } from './world-editor';

describe('Weltbearbeitung', () => {
  const worlds = { load: vi.fn(), save: vi.fn() };
  const world = {
    roomId: 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f',
    name: 'Neue Welt',
    description: '',
    startLocation: 'Die kleine Taverne',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    worlds.load.mockResolvedValue(world);
    TestBed.configureTestingModule({
      imports: [WorldEditor],
      providers: [{ provide: WorldService, useValue: worlds }],
    });
  });

  it('lädt und speichert die Welt der ausgewählten Gruppe', async () => {
    worlds.save.mockResolvedValue({
      ...world,
      name: 'Nebelreich',
      description: 'Nebel und Ruinen',
    });
    const fixture = TestBed.createComponent(WorldEditor);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const name = element.querySelector<HTMLInputElement>('#world-name');
    const description = element.querySelector<HTMLTextAreaElement>('#world-description');
    if (!name || !description) throw new Error('Weltformular fehlt');
    name.value = 'Nebelreich';
    name.dispatchEvent(new Event('input'));
    description.value = 'Nebel und Ruinen';
    description.dispatchEvent(new Event('input'));
    element
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(worlds.save).toHaveBeenCalledWith('A1B2C3D4E5', 'Nebelreich', 'Nebel und Ruinen');
    expect(element.textContent).toContain('Die Welt wurde gespeichert.');
    expect(element.textContent).toContain('Die kleine Taverne');
  });

  it('verwirft verspätete Weltdaten nach einem Gruppenwechsel', async () => {
    let resolveFirst: ((value: typeof world) => void) | undefined;
    worlds.load.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((resolve) => {
            resolveFirst = resolve;
          })
        : Promise.resolve({ ...world, name: 'Andere Welt' }),
    );
    const fixture = TestBed.createComponent(WorldEditor);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await fixture.whenStable();
    resolveFirst?.(world);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#world-name')?.value,
    ).toBe('Andere Welt');
  });
});

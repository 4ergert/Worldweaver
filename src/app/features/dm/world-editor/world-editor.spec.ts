import { TestBed } from '@angular/core/testing';
import { WorldService } from '../../../core/world/world.service';
import { CoDmService } from '../../../core/campaign/co-dm.service';
import { WorldEditor } from './world-editor';

describe('Weltbearbeitung', () => {
  const worlds = { load: vi.fn(), save: vi.fn() };
  const coDm = { suggest: vi.fn() };
  const world = {
    roomId: 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f',
    name: 'Neue Welt',
    description: '',
    startLocation: 'Die kleine Taverne',
    campaignScene: 'tavern',
    sharedMapView: 'detail',
    sharedMapViewVersion: '1c2796b3-7168-4daf-a832-7cf8e8d9ea1b',
    revealedWaypoints: ['tavern'],
  };

  function enterLocalKey(element: HTMLElement): void {
    const key = element.querySelector<HTMLInputElement>('#local-ai-key');
    if (!key) throw new Error('Zugangsschlüssel fehlt');
    key.value = 'local-test-key';
    key.dispatchEvent(new Event('input'));
  }

  beforeEach(() => {
    vi.resetAllMocks();
    worlds.load.mockResolvedValue(world);
    TestBed.configureTestingModule({
      imports: [WorldEditor],
      providers: [
        { provide: WorldService, useValue: worlds },
        { provide: CoDmService, useValue: coDm },
      ],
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

  it('übernimmt einen bearbeiteten Vorschlag erst ins Formular und speichert nicht automatisch', async () => {
    coDm.suggest.mockResolvedValue('Eine geheimnisvolle Szene.');
    const fixture = TestBed.createComponent(WorldEditor);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    enterLocalKey(element);
    const idea = element.querySelector<HTMLTextAreaElement>('#proposal-idea');
    if (!idea) throw new Error('KI-Formular fehlt');
    idea.value = 'Ein alter Turm';
    idea.dispatchEvent(new Event('input'));
    idea.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    const proposal = element.querySelector<HTMLTextAreaElement>('#proposal-text');
    if (!proposal) throw new Error('Vorschlag fehlt');
    proposal.value = 'Eine bearbeitete Szene.';
    proposal.dispatchEvent(new Event('input'));
    element.querySelector<HTMLButtonElement>('.proposal button')?.click();
    fixture.detectChanges();
    expect(element.querySelector<HTMLTextAreaElement>('#world-description')?.value).toBe(
      'Eine bearbeitete Szene.',
    );
    expect(worlds.save).not.toHaveBeenCalled();
    expect(coDm.suggest).toHaveBeenCalledWith(
      'A1B2C3D4E5',
      'scene',
      'Ein alter Turm',
      'local-test-key',
    );
  });

  it('zeigt je nach Bereich nur die Welt- oder die KI-Karte und meldet die Übernahme', async () => {
    coDm.suggest.mockResolvedValue('Eine geheimnisvolle Szene.');
    const fixture = TestBed.createComponent(WorldEditor);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.componentRef.setInput('section', 'ai');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const cards = () => [...element.querySelectorAll<HTMLElement>('.card')];
    expect(cards().map((card) => card.hidden)).toEqual([true, false]);
    fixture.componentRef.setInput('section', 'world');
    fixture.detectChanges();
    expect(cards().map((card) => card.hidden)).toEqual([false, true]);

    fixture.componentRef.setInput('section', 'ai');
    fixture.detectChanges();
    const adopted = vi.fn();
    fixture.componentInstance.adopted.subscribe(adopted);
    enterLocalKey(element);
    const idea = element.querySelector<HTMLTextAreaElement>('#proposal-idea');
    if (!idea) throw new Error('KI-Formular fehlt');
    idea.value = 'Ein alter Turm';
    idea.dispatchEvent(new Event('input'));
    idea.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.proposal button')?.click();
    expect(adopted).toHaveBeenCalledTimes(1);
  });

  it('verwirft einen verspäteten Vorschlag beim Gruppenwechsel', async () => {
    let resolveProposal: ((value: string) => void) | undefined;
    coDm.suggest.mockReturnValue(
      new Promise<string>((resolve) => {
        resolveProposal = resolve;
      }),
    );
    const fixture = TestBed.createComponent(WorldEditor);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    enterLocalKey(element);
    const idea = element.querySelector<HTMLTextAreaElement>('#proposal-idea');
    if (!idea) throw new Error('KI-Formular fehlt');
    idea.value = 'Ein Turm';
    idea.dispatchEvent(new Event('input'));
    idea.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    resolveProposal?.('Alter Vorschlag');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('#proposal-text')).toBeNull();
  });

  it('bewahrt den Vorschlag, wenn die Weltbeschreibung zu lang würde', async () => {
    worlds.load.mockResolvedValue({ ...world, description: 'a'.repeat(2998) });
    coDm.suggest.mockResolvedValue('Zu lang');
    const fixture = TestBed.createComponent(WorldEditor);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    enterLocalKey(element);
    const idea = element.querySelector<HTMLTextAreaElement>('#proposal-idea');
    if (!idea) throw new Error('KI-Formular fehlt');
    idea.value = 'Ein Turm';
    idea.dispatchEvent(new Event('input'));
    idea.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.proposal button')?.click();
    fixture.detectChanges();
    expect(element.querySelector<HTMLTextAreaElement>('#world-description')?.value).toBe(
      'a'.repeat(2998),
    );
    expect(element.querySelector<HTMLTextAreaElement>('#proposal-text')?.value).toBe('Zu lang');
    expect(element.textContent).toContain('höchstens 3000 Zeichen');
  });
});

import { TestBed } from '@angular/core/testing';
import { QuestJournal, QuestJournalService } from '../../core/gameplay/quest-journal.service';
import { QuestJournalView } from './quest-journal';

describe('Questtagebuch', () => {
  const service = { load: vi.fn(), watch: vi.fn(), save: vi.fn(), remove: vi.fn() };
  const roomId = 'room-1';
  const automatic = { id: 'find-leni', title: 'Finde Leni', description: 'Suche im Wald', completed: false, automatic: true };
  const manual = { id: 'manual-1', title: 'Suche die Laterne', description: '', completed: false, automatic: false };
  let update: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    update = undefined;
    service.load.mockResolvedValue({ roomId, quests: [automatic, manual] });
    service.save.mockResolvedValue(undefined);
    service.remove.mockResolvedValue(undefined);
    service.watch.mockImplementation(async (_id: string, observer: {
      onChange(): void; onConnection(status: string): void;
    }) => {
      update = observer.onChange;
      observer.onConnection('connected');
      return () => {};
    });
    TestBed.configureTestingModule({
      imports: [QuestJournalView],
      providers: [{ provide: QuestJournalService, useValue: service }],
    });
  });

  function create(mode: 'dm' | 'view') {
    const fixture = TestBed.createComponent(QuestJournalView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    return fixture;
  }

  it('zeigt Spielern Änderungen über Realtime, aber keine Bearbeitung', async () => {
    const fixture = create('view');
    await vi.waitFor(() => expect(update).toBeDefined());
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Finde Leni');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    service.load.mockResolvedValue({ roomId, quests: [{ ...automatic, completed: true }] });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Abgeschlossen');
      expect(fixture.nativeElement.textContent).not.toContain('Suche die Laterne');
    });
  });

  it('erlaubt der Spielleitung manuelle Quests anzulegen und zu löschen', async () => {
    const fixture = create('dm');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Quest hinzufügen');
    });
    const add = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.includes('Quest hinzufügen'));
    add?.click();
    fixture.detectChanges();
    const title = fixture.nativeElement.querySelector('#quest-title') as HTMLInputElement;
    title.value = 'Neue Aufgabe';
    title.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await vi.waitFor(() => expect(service.save).toHaveBeenCalledWith('A1B2C3D4E5', null, 'Neue Aufgabe', '', false));
    await vi.waitFor(() => {
      fixture.detectChanges();
      const deleteButton = fixture.nativeElement.querySelector('[aria-label="Suche die Laterne löschen"]') as HTMLButtonElement;
      expect(deleteButton.disabled).toBe(false);
    });
    fixture.nativeElement.querySelector('[aria-label="Suche die Laterne löschen"]').click();
    fixture.detectChanges();
    const confirm = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.includes('Ja, löschen'));
    confirm?.click();
    await vi.waitFor(() => expect(service.remove).toHaveBeenCalledWith('A1B2C3D4E5', 'manual-1'));
    expect(fixture.nativeElement.querySelector('[aria-label="Finde Leni bearbeiten"]')).toBeNull();
  });

  it('verwirft verspätete Daten nach einem Gruppenwechsel', async () => {
    let resolveOld: ((value: QuestJournal) => void) | undefined;
    service.load.mockImplementation((code: string) => code === 'A1B2C3D4E5'
      ? new Promise((resolve) => { resolveOld = resolve; })
      : Promise.resolve({ roomId: 'room-2', quests: [manual] }));
    const fixture = create('view');
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Suche die Laterne');
    });
    resolveOld?.({ roomId, quests: [automatic] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Finde Leni');
  });

  it('speichert Änderungen am Status einer eigenen Quest', async () => {
    const fixture = create('dm');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[aria-label="Suche die Laterne bearbeiten"]')).not.toBeNull();
    });
    fixture.nativeElement.querySelector('[aria-label="Suche die Laterne bearbeiten"]').click();
    fixture.detectChanges();
    const checkbox = fixture.nativeElement.querySelector('input[type="checkbox"]') as HTMLInputElement;
    checkbox.click();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await vi.waitFor(() => expect(service.save).toHaveBeenCalledWith(
      'A1B2C3D4E5', 'manual-1', 'Suche die Laterne', '', true,
    ));
  });

  it('meldet Fehler beim Speichern, ohne den Entwurf zu verwerfen', async () => {
    service.save.mockRejectedValue(new Error('access denied'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fixture = create('dm');
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[aria-label="Suche die Laterne bearbeiten"]')).not.toBeNull();
      });
      fixture.nativeElement.querySelector('[aria-label="Suche die Laterne bearbeiten"]').click();
      fixture.detectChanges();
      fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('konnte nicht gespeichert werden');
      });
      expect((fixture.nativeElement.querySelector('#quest-title') as HTMLInputElement).value).toBe('Suche die Laterne');
    } finally {
      log.mockRestore();
    }
  });
});

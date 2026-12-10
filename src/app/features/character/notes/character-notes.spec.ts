import { TestBed } from '@angular/core/testing';
import { CharacterNotesService } from '../../../core/characters/character-notes.service';
import { CharacterNotesView } from './character-notes';

describe('Private Charakternotizen', () => {
  const service = { load: vi.fn(), save: vi.fn() };
  const initial = { text: 'Erste Zeile\nZweite Zeile', version: 'v1' };

  beforeEach(() => {
    vi.resetAllMocks();
    service.load.mockResolvedValue(initial);
    service.save.mockResolvedValue({ text: 'Neue Notiz', version: 'v2' });
    TestBed.configureTestingModule({
      imports: [CharacterNotesView],
      providers: [{ provide: CharacterNotesService, useValue: service }],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(CharacterNotesView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    return fixture;
  }

  it('zeigt gespeicherte Notizen und speichert bearbeiteten Text', async () => {
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Erste Zeile');
    });
    expect(fixture.nativeElement.textContent).toContain('Nur du kannst');
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    expect(input.value).toBe(initial.text);
    input.value = 'Neue Notiz';
    input.dispatchEvent(new Event('input'));
    input.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.saved-notes')?.textContent).toBe('Neue Notiz');
    });
    expect(service.save).toHaveBeenCalledWith('A1B2C3D4E5', 'Neue Notiz', 'v1');
  });

  it('bewahrt den Entwurf bei Konflikten und lädt erst nach ausdrücklicher Auswahl neu', async () => {
    service.save.mockRejectedValue({ code: 'P0001', message: 'Character notes changed' });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fixture = create();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('button')).not.toBeNull();
      });
      fixture.nativeElement.querySelector('button').click();
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
      input.value = 'Mein Entwurf';
      input.dispatchEvent(new Event('input'));
      input
        .closest('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('anderswo geändert');
      });
      expect(input.value).toBe('Mein Entwurf');
      expect(service.load).toHaveBeenCalledTimes(1);
      service.load.mockResolvedValue({ text: 'Andere Fassung', version: 'v2' });
      fixture.nativeElement.querySelector('button').click();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Andere Fassung');
      });
    } finally {
      log.mockRestore();
    }
  });

  it('verwirft verspätete Notizen nach einem Gruppenwechsel', async () => {
    let resolveOld: ((value: { text: string; version: string }) => void) | undefined;
    service.load.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((resolve) => {
            resolveOld = resolve;
          })
        : Promise.resolve({ text: 'Neue Gruppe', version: 'v2' }),
    );
    const fixture = create();
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Neue Gruppe');
    });
    resolveOld?.({ text: 'Alte Gruppe', version: 'v1' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Alte Gruppe');
  });

  it('zeigt keinen verspäteten Speicherstand nach einem Gruppenwechsel', async () => {
    let resolveSave: ((value: { text: string; version: string }) => void) | undefined;
    service.save.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );
    service.load.mockImplementation((code: string) =>
      Promise.resolve(
        code === 'A1B2C3D4E5' ? initial : { text: 'Notiz der zweiten Gruppe', version: 'v3' },
      ),
    );
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Erste Zeile');
    });
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    input.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(resolveSave).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Notiz der zweiten Gruppe');
    });
    resolveSave?.({ text: 'Veralteter Speicherstand', version: 'v2' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Veralteter Speicherstand');
  });
});

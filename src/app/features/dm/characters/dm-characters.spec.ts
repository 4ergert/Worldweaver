import { TestBed } from '@angular/core/testing';
import { CharactersService } from '../../../core/characters/characters.service';
import { DmCharacters } from './dm-characters';

describe('Charaktere für die Spielleitung', () => {
  const service = { loadForDm: vi.fn(), setLevel: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      imports: [DmCharacters],
      providers: [{ provide: CharactersService, useValue: service }],
    });
  });

  it('zeigt gespeicherte Charaktere und aktualisiert auf Wunsch', async () => {
    service.loadForDm.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        playerId: 'user-1',
        playerName: 'Ada',
        name: 'Lira',
        species: 'Gnom',
        characterClass: 'Barde',
        level: 1,
        hpCurrent: 0,
        hpMax: 20,
        strength: 12,
        dexterity: null,
        constitution: null,
        intelligence: null,
        wisdom: null,
        charisma: 100,
        inventory: [{ id: 'item-1', name: 'Glühpilz', quantity: 1, mushroomId: 1 }],
      },
    ]);
    const fixture = TestBed.createComponent(DmCharacters);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Noch keine Charaktere');
    });
    fixture.nativeElement.querySelector('button').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Ada: Lira');
      expect(fixture.nativeElement.textContent).toContain('Gnom');
      expect(fixture.nativeElement.textContent).toContain('Barde');
      expect(fixture.nativeElement.textContent).toContain('Lebenspunkte: 0 / 20');
      expect(fixture.nativeElement.textContent).toContain('Stärke: 12');
      expect(fixture.nativeElement.textContent).toContain('Charisma: 100');
      expect(fixture.nativeElement.textContent).toContain('Glühpilz');
      expect(fixture.nativeElement.textContent).toContain('Stufe 1');
    });
    expect(service.loadForDm).toHaveBeenLastCalledWith('A1B2C3D4E5');

    service.setLevel.mockResolvedValue(undefined);
    fixture.nativeElement.querySelector('[aria-label="Stufe von Lira erhöhen"]').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(service.setLevel).toHaveBeenCalledWith('A1B2C3D4E5', 'user-1', 2);
      expect(fixture.nativeElement.textContent).toContain('Stufe 2');
    });
    expect(
      fixture.nativeElement.querySelector('[aria-label="Stufe von Lira senken"]').disabled,
    ).toBe(false);
  });

  it('verwirft verspätete Daten nach einem Gruppenwechsel', async () => {
    let resolveOld:
      | ((
          value: { playerName: string; name: string; species: string; characterClass: string }[],
        ) => void)
      | undefined;
    service.loadForDm.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((resolve) => {
            resolveOld = resolve;
          })
        : Promise.resolve([
            {
              playerName: 'Bela',
              name: 'Mira',
              species: 'Elf',
              characterClass: 'Magier',
              inventory: [],
            },
          ]),
    );
    const fixture = TestBed.createComponent(DmCharacters);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    resolveOld?.([{ playerName: 'Ada', name: 'Lira', species: 'Gnom', characterClass: 'Barde' }]);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mira');
    });
    expect(fixture.nativeElement.textContent).not.toContain('Lira');
  });
});

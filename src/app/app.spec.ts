import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { HubView } from './features/hub/hub-view';
import { DmView } from './features/dm/dm-view';
import { CharacterView } from './features/character/character-view';
import { GameRoomService } from './core/rooms/game-room.service';
import { AuthService } from './core/auth/auth.service';
import { CharactersService } from './core/characters/characters.service';
import { ParticipantsService } from './core/rooms/participants.service';
import { WorldService } from './core/world/world.service';

const playerRoom = { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' };

describe('Ansichten', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: {
            ready: signal(true),
            recovery: signal(false),
            user: signal({ id: 'user-1', is_anonymous: false }),
            initializationError: signal(''),
          },
        },
        {
          provide: GameRoomService,
          useValue: {
            listRooms: vi.fn(async (role: string) => (role === 'player' ? [playerRoom] : [])),
            selectedRoom: vi.fn((_role: string, rooms: unknown[]) => rooms[0] ?? null),
            rememberRoom: vi.fn(),
          },
        },
        {
          provide: ParticipantsService,
          useValue: {
            watchMembership: vi.fn().mockResolvedValue(() => {}),
            trackPresence: vi.fn().mockResolvedValue(() => {}),
          },
        },
        { provide: CharactersService, useValue: { load: vi.fn().mockResolvedValue(null) } },
        {
          provide: WorldService,
          useValue: {
            load: vi.fn().mockResolvedValue({ roomId: 'room-1' }),
            watch: vi.fn().mockResolvedValue(() => {}),
          },
        },
      ],
    });
  });

  async function openCharacterView(
    existing?: RouterTestingHarness,
  ): Promise<RouterTestingHarness> {
    const harness = existing ?? (await RouterTestingHarness.create());
    await harness.navigateByUrl('/charakter', CharacterView);
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('app-tab-bar .bar')).not.toBeNull();
    });
    return harness;
  }

  it('öffnet die Startübersicht als Startansicht', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/', HubView);
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.textContent).toContain('Als Spielleitung');
    });
  });

  it('leitet nicht angemeldete Nutzer zur Anmeldung um', async () => {
    TestBed.inject(AuthService).user.set(null);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter');
    expect(TestBed.inject(Router).url).toBe('/konto');
  });

  it('öffnet die Spielleitung und den Charakterbogen', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    expect(harness.routeNativeElement?.textContent).toContain('Spielleitung');
    const character = await openCharacterView(harness);
    expect(character.routeNativeElement?.textContent).toContain('Inventar');
  });

  it('zeigt die sechs Attribute als Platzhalter statt Beispielwerten', async () => {
    const harness = await openCharacterView();
    const attributes = harness.routeNativeElement?.querySelectorAll('.attributes > div');

    expect(attributes?.length).toBe(6);
    expect(
      Array.from(attributes ?? []).map((attribute) =>
        attribute.querySelector('dd')?.textContent?.trim(),
      ),
    ).toEqual(['–', '–', '–', '–', '–', '–']);
  });

  it('wechselt über die untere Leiste zwischen den Spielerbereichen', async () => {
    const harness = await openCharacterView();
    const element = harness.routeNativeElement;
    expect(element?.querySelectorAll('[role="tab"]').length).toBe(9);

    expect(element?.querySelector('.header-panel')).not.toBeNull();
    element?.querySelector<HTMLButtonElement>('#tab-inventory')?.click();
    harness.detectChanges();
    expect(element?.querySelector('.header-panel')).toBeNull();
    expect(element?.querySelector('#tab-inventory')?.getAttribute('aria-selected')).toBe('true');
    expect(element?.querySelector('.attributes')).toBeNull();
    expect(element?.textContent).toContain('Erstelle einen Charakter, um dein Inventar zu nutzen.');

    element?.querySelector<HTMLButtonElement>('#tab-map')?.click();
    harness.detectChanges();
    expect(element?.querySelector('app-world-display')).not.toBeNull();
    expect(element?.querySelector('app-world-display #world-group')).toBeNull();
  });
});

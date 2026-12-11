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
            listRooms: vi.fn().mockResolvedValue([]),
            selectedRoom: vi.fn().mockReturnValue(null),
          },
        },
        { provide: CharactersService, useValue: { load: vi.fn().mockResolvedValue(null) } },
      ],
    });
  });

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
    await harness.navigateByUrl('/charakter', CharacterView);
    expect(harness.routeNativeElement?.textContent).toContain('Inventar');
  });

  it('zeigt die sechs Attribute als Platzhalter statt Beispielwerten', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    const attributes = harness.routeNativeElement?.querySelectorAll('.attributes > div');

    expect(attributes?.length).toBe(6);
    expect(
      Array.from(attributes ?? []).map((attribute) =>
        attribute.querySelector('dd')?.textContent?.trim(),
      ),
    ).toEqual(['–', '–', '–', '–', '–', '–']);
  });
});

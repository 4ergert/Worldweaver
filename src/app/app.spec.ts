import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { WorldDisplay } from './features/world-display/world-display';
import { DmView } from './features/dm/dm-view';
import { CharacterView } from './features/character/character-view';
import { GameRoomService } from './core/game-room.service';
import { AuthService } from './core/auth.service';

describe('Ansichten', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: {
            ready: signal(true),
            user: signal(null),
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
      ],
    });
  });

  it('öffnet die Taverne als Startansicht', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/', WorldDisplay);
    expect(harness.routeNativeElement?.textContent).toContain('Die kleine Taverne');
  });

  it('öffnet die Spielleitung und den Charakterbogen', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    expect(harness.routeNativeElement?.textContent).toContain('Spielleitung');
    await harness.navigateByUrl('/charakter', CharacterView);
    expect(harness.routeNativeElement?.textContent).toContain('Inventar');
  });
});

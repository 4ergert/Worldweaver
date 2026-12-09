import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { GameRoomService } from './core/game-room.service';
import { ParticipantObserver, ParticipantsService } from './core/participants.service';
import { DmView } from './features/dm/dm-view';
import { CharacterView } from './features/character/character-view';

describe('Spielraum-Ansichten', () => {
  const rooms = {
    restoreRoom: vi.fn(),
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
  };
  const participants = { watch: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    rooms.restoreRoom.mockResolvedValue(null);
    participants.watch.mockImplementation(async (_code: string, observer: ParticipantObserver) => {
      observer.onConnection('connected');
      observer.onParticipants([]);
      return () => {};
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: GameRoomService, useValue: rooms },
        { provide: ParticipantsService, useValue: participants },
      ],
    });
  });

  it('zeigt den Code nach der Raumerstellung an', async () => {
    rooms.createRoom.mockResolvedValue({ code: 'A1B2C3D4E5', role: 'dm' });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    await harness.fixture.whenStable();
    harness.detectChanges();

    harness.routeNativeElement?.querySelector('button')?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(rooms.createRoom).toHaveBeenCalledOnce();
    expect(harness.routeNativeElement?.textContent).toContain('A1B2C3D4E5');
    expect(harness.routeNativeElement?.textContent).toContain('Noch keine Mitspieler');
  });

  it('aktualisiert die Teilnehmerliste und beendet das Abo beim Verlassen', async () => {
    let observer: ParticipantObserver | undefined;
    const stop = vi.fn();
    rooms.restoreRoom.mockResolvedValue({ code: 'A1B2C3D4E5', role: 'dm' });
    participants.watch.mockImplementation(async (_code: string, value: ParticipantObserver) => {
      observer = value;
      return stop;
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/spielleitung', DmView);
    await harness.fixture.whenStable();
    observer?.onConnection('connected');
    observer?.onParticipants([{ id: 'player-1', name: 'Ada' }]);
    harness.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Ada');
    expect(harness.routeNativeElement?.textContent).toContain('Echtzeit-Verbindung aktiv');
    observer?.onConnection('disconnected');
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Liste kann veraltet sein');
    await harness.navigateByUrl('/charakter', CharacterView);
    expect(stop).toHaveBeenCalledOnce();
  });

  it('lässt einen Spieler mit Code und Namen beitreten', async () => {
    rooms.joinRoom.mockResolvedValue({ code: 'A1B2C3D4E5', role: 'player', displayName: 'Ada' });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/charakter', CharacterView);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const element = harness.routeNativeElement;
    const code = element?.querySelector<HTMLInputElement>('#room-code');
    const name = element?.querySelector<HTMLInputElement>('#player-name');
    if (!code || !name) throw new Error('Beitrittsformular fehlt');
    code.value = 'A1B2C3D4E5';
    code.dispatchEvent(new Event('input'));
    name.value = 'Ada';
    name.dispatchEvent(new Event('input'));
    element
      ?.querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(rooms.joinRoom).toHaveBeenCalledWith('A1B2C3D4E5', 'Ada');
    expect(element?.textContent).toContain('Ada');
    expect(element?.textContent).toContain('A1B2C3D4E5');
  });
});

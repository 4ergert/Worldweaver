import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth.service';
import { GameRoomService } from '../../core/game-room.service';
import { MembershipObserver, ParticipantsService } from '../../core/participants.service';
import { WorldService } from '../../core/world.service';
import { WorldDisplay } from './world-display';

describe('Weltkarte', () => {
  const auth = {
    ready: signal(true),
    user: signal<{ id: string } | null>({ id: 'user-1' }),
    initializationError: signal(''),
  };
  const rooms = { listRooms: vi.fn(), selectedWorldRoom: vi.fn(), rememberRoom: vi.fn() };
  const participants = { watchMembership: vi.fn() };
  const worlds = { load: vi.fn(), watch: vi.fn() };
  const firstRoom = { code: 'A1B2C3D4E5', role: 'player', name: 'Helden', displayName: 'Ada' };
  const firstWorld = {
    roomId: 'c49048c2-c0e0-4b1f-adc0-e9192ac5454f',
    name: 'Nebelreich',
    description: 'Nebel und Ruinen',
    startLocation: 'Die kleine Taverne',
    campaignScene: 'tavern',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    auth.ready.set(true);
    auth.user.set({ id: 'user-1' });
    auth.initializationError.set('');
    rooms.listRooms.mockImplementation(async (role: string) =>
      role === 'player' ? [firstRoom] : [],
    );
    rooms.selectedWorldRoom.mockImplementation((groups: unknown[]) => groups[0] ?? null);
    worlds.load.mockResolvedValue(firstWorld);
    worlds.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        observer.onConnection('connected');
        return () => {};
      },
    );
    participants.watchMembership.mockImplementation(
      async (_code: string, observer: MembershipObserver) => {
        observer.onConnection('connected');
        observer.onActive();
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [WorldDisplay],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: GameRoomService, useValue: rooms },
        { provide: ParticipantsService, useValue: participants },
        { provide: WorldService, useValue: worlds },
      ],
    });
  });

  it('zeigt Gruppenmitgliedern die gespeicherte Welt und aktualisiert nach Änderungen', async () => {
    let update: (() => void) | undefined;
    worlds.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Nebelreich');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nebelreich');
    expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    expect(fixture.nativeElement.textContent).toContain('Die kleine Taverne');
    worlds.load.mockResolvedValue({ ...firstWorld, description: 'Ein neuer Morgen' });
    update?.();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Ein neuer Morgen');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ein neuer Morgen');
  });

  it('zeigt nach Ortswechsel den Waldrand statt der Tavernenkarte', async () => {
    let update: (() => void) | undefined;
    worlds.watch.mockImplementation(async (_id: string, observer: { onChange(): void }) => {
      update = observer.onChange;
      return () => {};
    });
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.map img')).not.toBeNull();
    });
    worlds.load.mockResolvedValue({ ...firstWorld, campaignScene: 'forest_edge' });
    update?.();
    await fixture.whenStable();
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Aktueller Ort: Waldrand');
    });
    expect(fixture.nativeElement.querySelector('.map img')).toBeNull();
  });

  it('entfernt die Weltdaten bei Entzug der Mitgliedschaft', async () => {
    let membership: MembershipObserver | undefined;
    const stop = vi.fn();
    participants.watchMembership.mockImplementation(
      async (_code: string, observer: MembershipObserver) => {
        membership = observer;
        observer.onConnection('connected');
        observer.onActive();
        return stop;
      },
    );
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    membership?.onRemoved();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Nebel und Ruinen');
    expect(fixture.nativeElement.textContent).toContain('nicht mehr Mitglied');
    expect(stop).toHaveBeenCalledOnce();
  });

  it('verwirft Weltdaten nach Abmeldung', async () => {
    const fixture = TestBed.createComponent(WorldDisplay);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nebel und Ruinen');
    auth.user.set(null);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Nebel und Ruinen');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Nebel und Ruinen');
  });
});

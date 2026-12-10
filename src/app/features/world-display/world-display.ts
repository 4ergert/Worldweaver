import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { GameRoom, GameRoomService } from '../../core/game-room.service';
import { TokenMap } from '../../core/map-tokens.service';
import { ParticipantConnection, ParticipantsService } from '../../core/participants.service';
import { CampaignScene, GameWorld, WorldService } from '../../core/world.service';
import { TokenMapView } from './token-map/token-map';

const locationNames: Record<Exclude<CampaignScene, 'tavern' | 'campaign_ending'>, string> = {
  forest_edge: 'Waldrand',
  forest_encounter: 'Düsterwald',
  forest_fork: 'Weggabelung',
  owl_bridge: 'Steinbrücke',
  baba_yaga_hut: 'Baba Jagas Hütte',
  glow_mushrooms: 'Glühpilzlichtung',
};

interface MapPoint {
  x: number;
  y: number;
}

const forestMapPoints: Record<CampaignScene, MapPoint> = {
  tavern: { x: 15.4, y: 80.5 },
  forest_edge: { x: 24, y: 55.7 },
  forest_encounter: { x: 39, y: 44 },
  forest_fork: { x: 55.3, y: 52.7 },
  owl_bridge: { x: 65.1, y: 39.8 },
  baba_yaga_hut: { x: 78.1, y: 25.4 },
  glow_mushrooms: { x: 92.1, y: 15.1 },
  campaign_ending: { x: 15.4, y: 80.5 },
};

const sceneMaps: Partial<Record<CampaignScene, TokenMap>> = {
  tavern: 'tavern',
  campaign_ending: 'tavern',
  forest_edge: 'forest_edge',
  forest_encounter: 'forest_encounter',
  forest_fork: 'forest_fork',
  owl_bridge: 'owl_bridge',
  baba_yaga_hut: 'hut',
  glow_mushrooms: 'glow_mushrooms',
};

const waypoints: ReadonlyArray<{ scene: CampaignScene; name: string }> = [
  { scene: 'tavern', name: 'Taverne' },
  { scene: 'forest_edge', name: 'Spuren am Waldrand' },
  { scene: 'forest_encounter', name: 'Begegnung mit den Schatten' },
  { scene: 'forest_fork', name: 'Die Weggabelung' },
  { scene: 'owl_bridge', name: 'Die Steinbrücke' },
  { scene: 'baba_yaga_hut', name: 'Baba Jagas Haus' },
  { scene: 'glow_mushrooms', name: 'Die Glühpilze' },
];

@Component({
  selector: 'app-world-display',
  imports: [TokenMapView],
  templateUrl: './world-display.html',
  styleUrl: './world-display.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorldDisplay implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly rooms = inject(GameRoomService);
  private readonly participants = inject(ParticipantsService);
  private readonly worlds = inject(WorldService);
  private stopMembership?: () => void;
  private stopWorld?: () => void;
  private groupsVersion = 0;
  private selectionVersion = 0;
  private worldVersion = 0;
  private requestVersion = 0;
  private followSharedView = false;
  private destroyed = false;
  protected readonly groups = signal<GameRoom[]>([]);
  protected readonly room = signal<GameRoom | null>(null);
  protected readonly world = signal<GameWorld | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly selectionError = signal('');
  protected readonly worldConnection = signal<ParticipantConnection>('connecting');
  protected readonly mapView = signal<'region' | 'detail'>('region');
  protected readonly waypoints = waypoints;

  protected currentUserId(): string {
    return this.auth.user()?.id ?? '';
  }

  protected currentLocation(scene: CampaignScene, startLocation: string): string {
    return scene === 'tavern' || scene === 'campaign_ending' ? startLocation : locationNames[scene];
  }

  protected mapPoint(scene: CampaignScene): MapPoint {
    return forestMapPoints[scene];
  }

  protected sceneMap(scene: CampaignScene): TokenMap | undefined {
    return sceneMaps[scene];
  }

  protected toggleSceneMap(): void {
    this.mapView.update((view) => (view === 'detail' ? 'region' : 'detail'));
  }

  constructor() {
    effect(() => {
      const ready = this.auth.ready();
      const userId = this.auth.user()?.id;
      const authError = this.auth.initializationError();
      if (ready) untracked(() => void this.loadGroups(userId, authError));
    });
  }

  private clearWorld(): void {
    this.worldVersion++;
    this.requestVersion++;
    this.stopWorld?.();
    this.stopWorld = undefined;
    this.world.set(null);
    this.followSharedView = false;
    this.worldConnection.set('connecting');
  }

  private clearSelection(): void {
    this.selectionVersion++;
    this.stopMembership?.();
    this.stopMembership = undefined;
    this.clearWorld();
    this.room.set(null);
  }

  private async loadGroups(userId: string | undefined, authError: string): Promise<void> {
    const version = ++this.groupsVersion;
    this.clearSelection();
    this.groups.set([]);
    this.error.set('');
    this.selectionError.set('');
    this.loading.set(true);
    try {
      if (authError) throw new Error(authError);
      if (!userId) return;
      const [dm, player] = await Promise.all([
        this.rooms.listRooms('dm'),
        this.rooms.listRooms('player'),
      ]);
      if (this.destroyed || version !== this.groupsVersion) return;
      const groups = [...dm, ...player];
      this.groups.set(groups);
      const selected = this.rooms.selectedWorldRoom(groups);
      if (selected) this.openGroup(selected);
    } catch (error) {
      if (this.destroyed || version !== this.groupsVersion) return;
      console.error('Gruppen für die Weltkarte konnten nicht geladen werden:', error);
      this.error.set('Die Gruppen konnten nicht geladen werden. Bitte lade die Seite erneut.');
    } finally {
      if (!this.destroyed && version === this.groupsVersion) this.loading.set(false);
    }
  }

  protected selectGroup(code: string): void {
    const selected = this.groups().find((group) => group.code === code);
    if (selected && selected.code !== this.room()?.code) this.openGroup(selected);
  }

  protected retryWorld(): void {
    const room = this.room();
    if (room) this.openGroup(room);
  }

  private openGroup(room: GameRoom): void {
    this.clearSelection();
    const version = this.selectionVersion;
    this.room.set(room);
    this.error.set('');
    this.selectionError.set('');
    try {
      this.rooms.rememberRoom(room);
    } catch (error) {
      console.error('Gruppenauswahl konnte nicht gespeichert werden:', error);
      this.selectionError.set(
        'Die Gruppenauswahl konnte für diese Sitzung nicht gespeichert werden.',
      );
    }
    if (room.role === 'dm') {
      void this.startWorld(room, version);
    } else {
      void this.startMembership(room, version);
    }
  }

  private async startMembership(room: GameRoom, version: number): Promise<void> {
    let active = false;
    let connected = false;
    let started = false;
    const startIfReady = () => {
      if (active && connected && !started) {
        started = true;
        void this.startWorld(room, version);
      }
    };
    try {
      const stop = await this.participants.watchMembership(room.code, {
        onActive: () => {
          if (this.destroyed || version !== this.selectionVersion) return;
          active = true;
          this.error.set('');
          startIfReady();
        },
        onRemoved: () => {
          if (this.destroyed || version !== this.selectionVersion) return;
          this.clearSelection();
          this.groups.update((groups) => groups.filter((group) => group.code !== room.code));
          this.error.set('Du bist nicht mehr Mitglied dieser Gruppe.');
        },
        onConnection: (status) => {
          if (this.destroyed || version !== this.selectionVersion) return;
          connected = status === 'connected';
          if (connected) {
            startIfReady();
          } else {
            active = false;
            started = false;
            this.clearWorld();
            if (status === 'disconnected') {
              this.error.set(
                'Die Gruppenmitgliedschaft kann nicht überprüft werden. Bitte verbinde erneut.',
              );
            }
          }
        },
        onError: (error) => {
          if (this.destroyed || version !== this.selectionVersion) return;
          active = false;
          started = false;
          this.clearWorld();
          console.error('Gruppenmitgliedschaft konnte nicht geprüft werden:', error);
          this.error.set('Die Gruppenmitgliedschaft konnte nicht überprüft werden.');
        },
      });
      if (this.destroyed || version !== this.selectionVersion) stop();
      else this.stopMembership = stop;
    } catch (error) {
      if (this.destroyed || version !== this.selectionVersion) return;
      console.error('Gruppenmitgliedschaft konnte nicht verbunden werden:', error);
      this.error.set('Die Gruppenmitgliedschaft konnte nicht verbunden werden.');
    }
  }

  private async startWorld(room: GameRoom, selection: number): Promise<void> {
    const version = ++this.worldVersion;
    const world = await this.refreshWorld(room, selection, version);
    if (
      !world ||
      this.destroyed ||
      selection !== this.selectionVersion ||
      version !== this.worldVersion
    )
      return;
    try {
      let disconnected = false;
      const stop = await this.worlds.watch(world.roomId, {
        onChange: () => void this.refreshWorld(room, selection, version),
        onConnection: (status) => {
          if (
            !this.destroyed &&
            selection === this.selectionVersion &&
            version === this.worldVersion
          ) {
            if (status === 'disconnected') disconnected = true;
            if (status === 'connected' && disconnected) {
              this.followSharedView = true;
              disconnected = false;
            }
            this.worldConnection.set(status);
          }
        },
      });
      if (this.destroyed || selection !== this.selectionVersion || version !== this.worldVersion)
        stop();
      else this.stopWorld = stop;
    } catch (error) {
      if (this.destroyed || selection !== this.selectionVersion || version !== this.worldVersion)
        return;
      console.error('Welt-Echtzeitverbindung konnte nicht gestartet werden:', error);
      this.worldConnection.set('disconnected');
    }
  }

  private async refreshWorld(
    room: GameRoom,
    selection: number,
    version: number,
  ): Promise<GameWorld | null> {
    if (this.destroyed || selection !== this.selectionVersion || version !== this.worldVersion)
      return null;
    const request = ++this.requestVersion;
    try {
      const world = await this.worlds.load(room.code);
      if (
        this.destroyed ||
        selection !== this.selectionVersion ||
        version !== this.worldVersion ||
        request !== this.requestVersion
      )
        return null;
      if (
        this.followSharedView ||
        this.world()?.campaignScene !== world.campaignScene ||
        this.world()?.sharedMapViewVersion !== world.sharedMapViewVersion
      ) {
        this.mapView.set(world.sharedMapView);
      }
      this.followSharedView = false;
      this.world.set(world);
      this.error.set('');
      return world;
    } catch (error) {
      if (
        this.destroyed ||
        selection !== this.selectionVersion ||
        version !== this.worldVersion ||
        request !== this.requestVersion
      )
        return null;
      console.error('Welt konnte nicht geladen werden:', error);
      this.world.set(null);
      this.error.set('Die Welt konnte nicht geladen werden. Bitte versuche es erneut.');
      return null;
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.groupsVersion++;
    this.clearSelection();
  }
}

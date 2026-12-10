import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import { CampaignService, DmScene } from '../../../core/campaign/campaign.service';
import { forestWaypointList, ForestWaypointId } from '../../../core/world/forest-waypoints';
import {
  CampaignScene,
  campaignScenes,
  SharedMapView,
  WorldService,
} from '../../../core/world/world.service';
import { NpcControls } from './npc-controls';
import { ForestForkView } from '../../world-display/forest-fork/forest-fork';
import { GlowMushroomsView } from '../../world-display/glow-mushrooms/glow-mushrooms';
import { OwlBridgeView } from '../../world-display/owl-bridge/owl-bridge';
import { CampaignFinaleView } from '../../world-display/campaign-finale/campaign-finale';

const sceneTitles: Record<CampaignScene, string> = {
  tavern: 'Die kleine Taverne',
  forest_edge: 'Waldrand',
  forest_encounter: 'Düsterwald · Schattenwesen',
  forest_fork: 'Die Weggabelung',
  owl_bridge: 'Steinbrücke · Rätsel der Eule',
  baba_yaga_hut: 'Baba Jagas Hütte',
  glow_mushrooms: 'Die Glühpilze',
  campaign_ending: 'Wieder in der Taverne',
};

@Component({
  selector: 'app-campaign-view',
  imports: [NpcControls, ForestForkView, GlowMushroomsView, OwlBridgeView, CampaignFinaleView],
  templateUrl: './campaign-view.html',
  styleUrl: './campaign-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampaignView implements OnDestroy {
  readonly roomCode = input.required<string>();
  private readonly campaign = inject(CampaignService);
  private readonly worlds = inject(WorldService);
  private version = 0;
  private request = 0;
  private destroyed = false;
  private stopWatching?: () => void;
  protected readonly scene = signal<DmScene | null>(null);
  protected readonly roomId = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly moving = signal(false);
  protected readonly viewSaving = signal(false);
  protected readonly fogSaving = signal(false);
  protected readonly sharedView = signal<SharedMapView | null>(null);
  protected readonly revealedWaypoints = signal<ForestWaypointId[]>([]);
  protected readonly waypoints = forestWaypointList;
  protected readonly error = signal('');
  protected readonly disconnected = signal(false);

  protected title(scene: CampaignScene): string {
    return sceneTitles[scene];
  }

  protected previousScene(scene: CampaignScene): CampaignScene | null {
    const index = campaignScenes.indexOf(scene);
    return index > 0 ? campaignScenes[index - 1] : null;
  }

  protected nextScene(scene: CampaignScene): CampaignScene | null {
    const index = campaignScenes.indexOf(scene);
    return index < campaignScenes.length - 1 ? campaignScenes[index + 1] : null;
  }

  constructor() {
    effect(() => {
      const code = this.roomCode();
      untracked(() => void this.connect(code));
    });
  }

  protected async connect(code: string): Promise<void> {
    const version = ++this.version;
    this.request++;
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.scene.set(null);
    this.roomId.set(null);
    this.loading.set(true);
    this.moving.set(false);
    this.viewSaving.set(false);
    this.fogSaving.set(false);
    this.sharedView.set(null);
    this.revealedWaypoints.set([]);
    this.error.set('');
    this.disconnected.set(false);
    try {
      const world = await this.worlds.load(code);
      if (this.destroyed || version !== this.version) return;
      await this.refresh(code, version);
      if (this.destroyed || version !== this.version) return;
      const stop = await this.worlds.watch(world.roomId, {
        onChange: () => void this.refresh(code, version),
        onConnection: (status) => {
          if (!this.destroyed && version === this.version)
            this.disconnected.set(status === 'disconnected');
        },
      });
      if (this.destroyed || version !== this.version) stop();
      else this.stopWatching = stop;
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('Kampagne konnte nicht geladen werden:', error);
      this.error.set('Die Kampagne konnte nicht geladen werden. Bitte versuche es erneut.');
    } finally {
      if (!this.destroyed && version === this.version) this.loading.set(false);
    }
  }

  private async refresh(code: string, version: number): Promise<void> {
    if (this.destroyed || version !== this.version) return;
    const request = ++this.request;
    try {
      const [scene, world] = await Promise.all([this.campaign.load(code), this.worlds.load(code)]);
      if (this.destroyed || version !== this.version || request !== this.request) return;
      this.scene.set(scene);
      this.roomId.set(world.roomId);
      this.sharedView.set(world.sharedMapView);
      this.revealedWaypoints.set(world.revealedWaypoints);
      this.error.set('');
    } catch (error) {
      if (this.destroyed || version !== this.version || request !== this.request) return;
      console.error('Kampagnenszene konnte nicht geladen werden:', error);
      this.scene.set(null);
      this.roomId.set(null);
      this.sharedView.set(null);
      this.revealedWaypoints.set([]);
      this.error.set('Die Kampagnenszene konnte nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  protected async move(target: CampaignScene): Promise<void> {
    const current = this.scene()?.scene;
    if (
      this.moving() ||
      this.viewSaving() ||
      this.fogSaving() ||
      !current ||
      (target !== this.previousScene(current) && target !== this.nextScene(current))
    )
      return;
    const version = this.version;
    ++this.request;
    this.moving.set(true);
    this.error.set('');
    try {
      const scene = await this.campaign.move(this.roomCode(), target);
      if (this.destroyed || version !== this.version) return;
      this.scene.set(scene);
      await this.refresh(this.roomCode(), version);
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('Ortswechsel fehlgeschlagen:', error);
      this.error.set(
        'Der Ortswechsel konnte nicht gespeichert werden. Bitte lade die Kampagne erneut.',
      );
    } finally {
      if (!this.destroyed && version === this.version) this.moving.set(false);
    }
  }

  protected async setSharedView(view: SharedMapView): Promise<void> {
    if (this.moving() || this.viewSaving() || this.fogSaving() || !this.scene()) return;
    const version = this.version;
    ++this.request;
    this.viewSaving.set(true);
    this.error.set('');
    try {
      await this.worlds.setSharedMapView(this.roomCode(), view);
      if (this.destroyed || version !== this.version) return;
      await this.refresh(this.roomCode(), version);
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('Gemeinsame Ansicht konnte nicht gespeichert werden:', error);
      this.error.set(
        'Die gemeinsame Ansicht konnte nicht gespeichert werden. Bitte versuche es erneut.',
      );
    } finally {
      if (!this.destroyed && version === this.version) this.viewSaving.set(false);
    }
  }

  protected async setWaypointRevealed(
    waypoint: ForestWaypointId,
    revealed: boolean,
  ): Promise<void> {
    if (
      this.moving() ||
      this.viewSaving() ||
      this.fogSaving() ||
      !this.scene() ||
      this.revealedWaypoints().includes(waypoint) === revealed
    )
      return;
    const version = this.version;
    ++this.request;
    this.fogSaving.set(true);
    this.error.set('');
    try {
      if (revealed) {
        await this.worlds.revealForestWaypoint(this.roomCode(), waypoint);
      } else {
        await this.worlds.coverForestWaypoint(this.roomCode(), waypoint);
      }
      if (this.destroyed || version !== this.version) return;
      await this.refresh(this.roomCode(), version);
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('Kartenbereich konnte nicht geändert werden:', error);
      this.error.set('Der Kartenbereich konnte nicht geändert werden. Bitte versuche es erneut.');
    } finally {
      if (!this.destroyed && version === this.version) this.fogSaving.set(false);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.version++;
    this.request++;
    this.stopWatching?.();
  }
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  ForestWaypointId,
  forestWaypointList,
  forestWaypoints,
} from '../../../core/world/forest-waypoints';
import { CampaignScene } from '../../../core/world/world.service';

/** Waldübersicht mit Nebel über den noch nicht aufgedeckten Wegpunkten und Standort-Marker. */
@Component({
  selector: 'app-forest-map',
  templateUrl: './forest-map.html',
  styleUrl: './forest-map.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForestMap {
  readonly revealed = input.required<readonly ForestWaypointId[]>();
  readonly scene = input.required<CampaignScene>();
  readonly place = input('');

  protected readonly waypoints = forestWaypointList;
  protected readonly current = computed<ForestWaypointId>(() =>
    this.scene() === 'campaign_ending' ? 'tavern' : (this.scene() as ForestWaypointId),
  );
  protected readonly point = computed(() => forestWaypoints[this.current()]);
}

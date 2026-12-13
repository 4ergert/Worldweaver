import { CampaignScene } from './world.service';
import { TokenMap } from './map-tokens.service';

export const locationNames: Record<Exclude<CampaignScene, 'tavern' | 'campaign_ending'>, string> = {
  forest_edge: 'Waldrand',
  forest_encounter: 'Düsterwald',
  forest_fork: 'Weggabelung',
  owl_bridge: 'Steinbrücke',
  baba_yaga_hut: 'Baba Jagas Hütte',
  glow_mushrooms: 'Glühpilzlichtung',
};

export const sceneMaps: Partial<Record<CampaignScene, TokenMap>> = {
  tavern: 'tavern',
  campaign_ending: 'tavern',
  forest_edge: 'forest_edge',
  forest_encounter: 'forest_encounter',
  forest_fork: 'forest_fork',
  owl_bridge: 'owl_bridge',
  baba_yaga_hut: 'hut',
  glow_mushrooms: 'glow_mushrooms',
};

export function currentLocation(scene: CampaignScene, startLocation: string): string {
  return scene === 'tavern' || scene === 'campaign_ending' ? startLocation : locationNames[scene];
}

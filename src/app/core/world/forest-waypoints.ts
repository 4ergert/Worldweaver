export const forestWaypoints = {
  tavern: { id: 'tavern', name: 'Taverne', x: 15.4, y: 80.5 },
  forest_edge: { id: 'forest_edge', name: 'Spuren am Waldrand', x: 24, y: 55.7 },
  forest_encounter: { id: 'forest_encounter', name: 'Begegnung mit den Schatten', x: 39, y: 44 },
  forest_fork: { id: 'forest_fork', name: 'Die Weggabelung', x: 55.3, y: 52.7 },
  owl_bridge: { id: 'owl_bridge', name: 'Die Steinbrücke', x: 65.1, y: 39.8 },
  baba_yaga_hut: { id: 'baba_yaga_hut', name: 'Baba Jagas Haus', x: 78.1, y: 25.4 },
  glow_mushrooms: { id: 'glow_mushrooms', name: 'Die Glühpilze', x: 92.1, y: 15.1 },
} as const;

export type ForestWaypointId = keyof typeof forestWaypoints;
export const forestWaypointList = Object.values(forestWaypoints);

export function isForestWaypointId(value: unknown): value is ForestWaypointId {
  return typeof value === 'string' && Object.hasOwn(forestWaypoints, value);
}

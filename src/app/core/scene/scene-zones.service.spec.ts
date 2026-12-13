import { parseSceneEditor, parseSceneZone, parseTapResult } from './scene-zones.service';
import { parseNpcAnnouncement } from '../npc/npc-interaction.service';

const id = '11111111-1111-4111-8111-111111111111';
const zone = {
  id, name: 'Kamin', map: 'tavern', x: 64, y: 21, w: 9, h: 12, radius: 12, active: true,
  requiresItem: 'lantern', requiresFlag: null, setsFlag: 'lantern_lit',
  successText: 'Die Laterne brennt.', missingText: null, farText: null, doneText: null,
};

describe('Szenenzonen', () => {
  it('liest Zonen und macht fehlende Texte zu leeren Feldern', () => {
    const parsed = parseSceneZone(zone);
    expect(parsed.requiresFlag).toBe('');
    expect(parsed.setsFlag).toBe('lantern_lit');
    expect(parseSceneEditor({ roomId: id, zones: [zone], flags: [{ flag: 'lantern_lit', set: false }] }).flags)
      .toEqual([{ flag: 'lantern_lit', set: false }]);
  });

  it('lehnt ungültige Zonen und Zustände ab', () => {
    expect(() => parseSceneZone({ ...zone, w: 0 })).toThrow();
    expect(() => parseSceneZone({ ...zone, map: 'keller' })).toThrow();
    expect(() => parseSceneZone({ ...zone, setsFlag: 'Lantern Lit' })).toThrow();
    expect(() => parseSceneZone({ ...zone, successText: ' ' })).toThrow();
  });

  it('liest Antworten auf Tipps und lehnt unbekannte Ergebnisse ab', () => {
    expect(parseTapResult({ result: 'none', message: null })).toEqual({ result: 'none', message: null });
    expect(parseTapResult({ result: 'far', message: 'Zu weit.' }).message).toBe('Zu weit.');
    expect(() => parseTapResult({ result: 'boom', message: null })).toThrow();
  });

  it('liest Einblendungen aus Zonen ohne NSC', () => {
    const parsed = parseNpcAnnouncement({ id, kind: 'scene', title: 'Kamin', text: 'Die Laterne brennt.' });
    expect(parsed?.kind).toBe('scene');
    expect(parsed?.npcKey).toBeUndefined();
    expect(() => parseNpcAnnouncement({ id, kind: 'answer', title: 'Mara', text: 'Hi' })).toThrow();
  });
});

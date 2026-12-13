import { parseNpcAnnouncement, parseNpcProfile } from './npc-interaction.service';

const id = '11111111-1111-4111-8111-111111111111';

describe('NSC-Daten', () => {
  it('liest das Profil für Spieler ohne Antworten und Gegenstände', () => {
    const profile = parseNpcProfile({
      roomId: id,
      key: 'mara',
      name: 'Mara',
      role: 'Wirtin',
      description: 'Sorgt sich.',
      topics: [{ id, question: 'Wo ist Leni?' }],
      gifts: [],
    });
    expect(profile.topics[0].answer).toBeUndefined();
    expect(profile.gifts).toEqual([]);
  });

  it('lehnt ungültige Antworten des Servers ab', () => {
    expect(() =>
      parseNpcProfile({ roomId: 'x', key: 'mara', name: 'Mara', role: '', description: '', topics: [], gifts: [] }),
    ).toThrow();
    expect(() =>
      parseNpcProfile({
        roomId: id, key: 'mara', name: 'Mara', role: '', description: '', topics: [],
        gifts: [{ id, name: 'Schal', quantity: 0, given: false }],
      }),
    ).toThrow();
    expect(() => parseNpcAnnouncement({ id, kind: 'chat', npcKey: 'mara', title: 'Mara', text: 'Hi' })).toThrow();
  });

  it('liest eine Einblendung und erlaubt fehlende', () => {
    expect(parseNpcAnnouncement(null)).toBeNull();
    expect(
      parseNpcAnnouncement({ id, kind: 'gift', npcKey: 'mara', title: 'Mara', text: 'Mara übergibt Schal an Mira.' })?.kind,
    ).toBe('gift');
  });
});

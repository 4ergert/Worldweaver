import { TestBed } from '@angular/core/testing';
import { NpcTokensService } from '../../../core/world/npc-tokens.service';
import { NpcControls } from './npc-controls';

describe('Tavernenfiguren', () => {
  const npcs = { load: vi.fn(), watch: vi.fn(), setVisible: vi.fn() };
  const mara = { key: 'mara', name: 'Mara', visible: true, x: 76, y: 51 };
  const forester = { key: 'forester', name: 'Förster', visible: true, x: 61, y: 36 };

  beforeEach(() => {
    vi.resetAllMocks();
    npcs.load.mockResolvedValue([forester, mara]);
    npcs.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        observer.onConnection('connected');
        return () => {};
      },
    );
    npcs.setVisible.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [NpcControls],
      providers: [{ provide: NpcTokensService, useValue: npcs }],
    });
  });

  function create(map: 'tavern' | 'forest_encounter' | 'hut' = 'tavern') {
    const fixture = TestBed.createComponent(NpcControls);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.componentRef.setInput('roomId', 'room-1');
    fixture.componentRef.setInput('map', map);
    const titles = {
      tavern: 'Tavernenfiguren',
      forest_encounter: 'Schattenwesen',
      hut: 'Hüttenfiguren',
    };
    fixture.componentRef.setInput('title', titles[map]);
    fixture.detectChanges();
    return fixture;
  }

  it('blendet Leni und Baba Jaga für die Rückkehr zur Taverne einzeln ein', async () => {
    const baba = { key: 'baba_yaga', name: 'Baba Jaga', visible: false, x: 44, y: 44 };
    const leni = { key: 'leni', name: 'Leni', visible: false, x: 53, y: 38 };
    npcs.load.mockResolvedValue([baba, forester, leni, mara]);
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Baba Jaga einblenden');
      expect(fixture.nativeElement.textContent).toContain('Leni einblenden');
      expect(fixture.nativeElement.textContent).toContain('Mara ausblenden');
    });
    npcs.load.mockResolvedValue([baba, forester, { ...leni, visible: true }, mara]);
    fixture.nativeElement.querySelectorAll('li button')[2].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Leni ausblenden');
    });
    expect(npcs.setVisible).toHaveBeenCalledWith('A1B2C3D4E5', 'tavern', 'leni', true);
    expect(fixture.nativeElement.textContent).toContain('Baba Jaga einblenden');
    npcs.load.mockResolvedValue([{ ...baba, visible: true }, forester, { ...leni, visible: true }, mara]);
    fixture.nativeElement.querySelectorAll('li button')[0].click();
    await vi.waitFor(() =>
      expect(npcs.setVisible).toHaveBeenLastCalledWith('A1B2C3D4E5', 'tavern', 'baba_yaga', true),
    );
  });

  it('blendet Baba Jaga und Leni auf der Hüttenkarte einzeln ein', async () => {
    const figures = [
      { key: 'baba_yaga', name: 'Baba Jaga', visible: false, x: 39, y: 42 },
      { key: 'leni', name: 'Leni', visible: false, x: 64, y: 35 },
    ];
    npcs.load.mockResolvedValue(figures);
    const fixture = create('hut');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Baba Jaga einblenden');
      expect(fixture.nativeElement.textContent).toContain('Leni einblenden');
    });
    expect(npcs.load).toHaveBeenCalledWith('room-1', 'hut', false);
    npcs.load.mockResolvedValue([{ ...figures[0], visible: true }, figures[1]]);
    fixture.nativeElement.querySelectorAll('li button')[0].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Baba Jaga ausblenden');
    });
    expect(npcs.setVisible).toHaveBeenCalledWith('A1B2C3D4E5', 'hut', 'baba_yaga', true);
    expect(fixture.nativeElement.textContent).toContain('Leni einblenden');
    npcs.load.mockResolvedValue([
      { ...figures[0], visible: true },
      { ...figures[1], visible: true },
    ]);
    fixture.nativeElement.querySelectorAll('li button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Leni ausblenden');
    });
    expect(npcs.setVisible).toHaveBeenCalledWith('A1B2C3D4E5', 'hut', 'leni', true);
  });

  it('schaltet die Sichtbarkeit eines einzelnen Schattenwesens auf der Waldkampfkarte', async () => {
    const shadows = [
      { key: 'shadow_1', name: 'Schatten 1', visible: true, x: 32, y: 42 },
      { key: 'shadow_2', name: 'Schatten 2', visible: true, x: 68, y: 42 },
      { key: 'shadow_3', name: 'Schatten 3', visible: true, x: 50, y: 30 },
    ];
    npcs.load.mockResolvedValue(shadows);
    const fixture = create('forest_encounter');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Schatten 2 ausblenden');
    });
    expect(npcs.load).toHaveBeenCalledWith('room-1', 'forest_encounter', false);
    npcs.load.mockResolvedValue([shadows[0], { ...shadows[1], visible: false }, shadows[2]]);
    fixture.nativeElement.querySelectorAll('li button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Schatten 2 einblenden');
    });
    expect(npcs.setVisible).toHaveBeenCalledWith(
      'A1B2C3D4E5',
      'forest_encounter',
      'shadow_2',
      false,
    );
    expect(fixture.nativeElement.textContent).toContain('Schatten 1 ausblenden');
    expect(fixture.nativeElement.textContent).toContain('Schatten 3 ausblenden');
  });

  it('blendet ein anfangs verborgenes Schattenwesen einzeln ein', async () => {
    const shadows = [
      { key: 'shadow_1', name: 'Schatten 1', visible: false, x: 32, y: 42 },
      { key: 'shadow_2', name: 'Schatten 2', visible: false, x: 68, y: 42 },
      { key: 'shadow_3', name: 'Schatten 3', visible: false, x: 50, y: 30 },
    ];
    npcs.load.mockResolvedValue(shadows);
    const fixture = create('forest_encounter');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Schatten 2 einblenden');
    });
    npcs.load.mockResolvedValue([shadows[0], { ...shadows[1], visible: true }, shadows[2]]);
    fixture.nativeElement.querySelectorAll('li button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Schatten 2 ausblenden');
    });
    expect(npcs.setVisible).toHaveBeenCalledWith(
      'A1B2C3D4E5',
      'forest_encounter',
      'shadow_2',
      true,
    );
    expect(fixture.nativeElement.textContent).toContain('Schatten 1 einblenden');
    expect(fixture.nativeElement.textContent).toContain('Schatten 3 einblenden');
  });

  it('verwirft verspätete Daten nach einem Kartenwechsel', async () => {
    let resolveTavern: ((value: (typeof mara)[]) => void) | undefined;
    npcs.load.mockImplementation((_roomId: string, map: string) =>
      map === 'tavern'
        ? new Promise((resolve) => {
            resolveTavern = resolve;
          })
        : Promise.resolve([{ key: 'shadow_1', name: 'Schatten 1', visible: true, x: 32, y: 42 }]),
    );
    const fixture = create();
    await vi.waitFor(() => expect(resolveTavern).toBeDefined());
    fixture.componentRef.setInput('map', 'forest_encounter');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Schatten 1 ausblenden');
    });
    resolveTavern?.([mara]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Mara');
  });

  it('blendet NSC aus und wieder ein', async () => {
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara ausblenden');
    });
    expect(npcs.load).toHaveBeenCalledWith('room-1', 'tavern', false);
    npcs.load.mockResolvedValue([forester, { ...mara, visible: false }]);
    fixture.nativeElement.querySelectorAll('li button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara einblenden');
    });
    expect(npcs.setVisible).toHaveBeenCalledWith('A1B2C3D4E5', 'tavern', 'mara', false);
    npcs.load.mockResolvedValue([forester, mara]);
    fixture.nativeElement.querySelectorAll('li button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara ausblenden');
    });
    expect(npcs.setVisible).toHaveBeenLastCalledWith('A1B2C3D4E5', 'tavern', 'mara', true);
  });

  it('zeigt Fehler beim Ausblenden und übernimmt keinen ungespeicherten Zustand', async () => {
    npcs.setVisible.mockRejectedValue(new Error('access denied'));
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara ausblenden');
    });
    fixture.nativeElement.querySelectorAll('li button')[1].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        'NSC-Sichtbarkeit konnte nicht gespeichert',
      );
    });
    expect(fixture.nativeElement.textContent).toContain('Mara ausblenden');
  });

  it('aktualisiert die Sichtbarkeit nach einer Änderung über Realtime', async () => {
    let update: (() => void) | undefined;
    npcs.watch.mockImplementation(
      async (_id: string, observer: { onChange(): void; onConnection(status: string): void }) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara ausblenden');
    });
    npcs.load.mockResolvedValue([forester, { ...mara, visible: false }]);
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara einblenden');
    });
  });

  it('ignoriert verspätete Änderungen nach einem Gruppenwechsel', async () => {
    let finish: (() => void) | undefined;
    npcs.setVisible.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    npcs.load.mockImplementation(async (roomId: string) =>
      roomId === 'room-1' ? [mara] : [{ ...forester, visible: false }],
    );
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Mara ausblenden');
    });
    fixture.nativeElement.querySelector('li button').click();
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.componentRef.setInput('roomId', 'room-2');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Förster einblenden');
    });
    const oldRoomLoads = npcs.load.mock.calls.filter((call) => call[0] === 'room-1').length;
    finish?.();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Mara');
    expect(npcs.load.mock.calls.filter((call) => call[0] === 'room-1')).toHaveLength(oldRoomLoads);
  });
});

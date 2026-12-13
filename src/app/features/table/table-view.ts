import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DiceRoll, DiceRollService } from '../../core/gameplay/dice-roll.service';
import { FullscreenService } from '../../core/fullscreen.service';
import { GameRoom } from '../../core/rooms/game-room.service';
import { ParticipantConnection } from '../../core/rooms/participants.service';
import { TableService, TableSession, TableState, tokenFromHash } from '../../core/table/table.service';
import { WakeLockService } from '../../core/wake-lock.service';
import { currentLocation, sceneMaps } from '../../core/world/scene-maps';
import { GameWorld, WorldService } from '../../core/world/world.service';
import { QuestJournalView } from '../quests/quest-journal';
import { TableDice } from './table-dice';
import { TableNotice, TableNotices } from './table-notices';
import { CampaignFinaleView } from '../world-display/campaign-finale/campaign-finale';
import { ForestForkView } from '../world-display/forest-fork/forest-fork';
import { ForestMap } from '../world-display/forest-map/forest-map';
import { NpcAnnouncementView } from '../npc/npc-announcement';
import { NpcCard } from '../npc/npc-card';
import { OwlBridgeView } from '../world-display/owl-bridge/owl-bridge';
import { TokenMapView } from '../world-display/token-map/token-map';

type Phase = 'loading' | 'invalid' | 'start' | 'ready' | 'ended' | 'expired';
type Tab = 'map' | 'quests' | 'combat' | 'menu';

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const FADE_MS = 450;
// Ein Tippen darf kaum wandern und nicht lange dauern, sonst ist es Verschieben
const TAP_SLOP = 10;
const TAP_MS = 500;

const tabs: readonly { id: Tab; label: string }[] = [
  { id: 'map', label: 'Karte' },
  { id: 'quests', label: 'Questlog' },
  { id: 'combat', label: 'Kampf' },
  { id: 'menu', label: 'Menü' },
];

/** Gemeinsames Spielfeld für ein Tablet in der Tischmitte. */
@Component({
  selector: 'app-table-view',
  imports: [
    CampaignFinaleView,
    ForestForkView,
    ForestMap,
    NpcAnnouncementView,
    NpcCard,
    OwlBridgeView,
    QuestJournalView,
    TableDice,
    TableNotices,
    TokenMapView,
  ],
  templateUrl: './table-view.html',
  styleUrl: './table-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:visibilitychange)': 'recover()',
    '(window:online)': 'recover()',
  },
})
export class TableView implements OnDestroy {
  protected readonly tabs = tabs;
  protected readonly tab = signal<Tab>('map');
  protected readonly phase = signal<Phase>('loading');
  protected readonly message = signal('');
  protected readonly session = signal<TableSession | null>(null);
  protected readonly world = signal<GameWorld | null>(null);
  protected readonly shown = signal<GameWorld | null>(null);
  protected readonly fading = signal(false);
  protected readonly tableState = signal<TableState | null>(null);
  protected readonly connection = signal<ParticipantConnection>('connecting');
  protected readonly mapView = signal<'region' | 'detail'>('region');
  protected readonly activePlayer = signal<string | null>(null);
  protected readonly npcKey = signal<string | null>(null);
  protected readonly toast = signal('');
  protected readonly dice = signal<DiceRoll | null | undefined>(undefined);
  protected readonly dismissed = signal<ReadonlySet<string>>(new Set());
  protected readonly confirmLeave = signal(false);
  protected readonly fullscreen = inject(FullscreenService);
  protected readonly wakeLock = inject(WakeLockService);
  protected readonly room = computed<GameRoom | null>(() => {
    const session = this.session();
    return session
      ? { code: session.roomCode, role: 'player', name: 'Tisch', displayName: 'Tisch' }
      : null;
  });
  protected readonly detailMap = computed(() => {
    const scene = this.shown()?.campaignScene;
    return scene ? sceneMaps[scene] : undefined;
  });
  protected readonly detail = computed(() => (this.mapView() === 'detail' ? this.detailMap() : undefined));
  protected readonly place = computed(() => {
    const world = this.shown();
    return world ? currentLocation(world.campaignScene, world.startLocation) : '';
  });
  protected readonly fork = viewChild(ForestForkView);
  private readonly tokenMap = viewChild(TokenMapView);
  protected readonly bridge = viewChild(OwlBridgeView);
  protected readonly finale = viewChild(CampaignFinaleView);
  protected readonly notices = computed<TableNotice[]>(() => {
    const list: TableNotice[] = [];
    const hint = this.tableState()?.hint;
    if (hint) list.push({ key: `hint:${hint}`, title: 'Hinweis', text: hint });
    const bridge = this.bridge()?.state();
    if (bridge?.riddle)
      list.push({ key: `riddle:${bridge.riddle}`, title: 'Das Rätsel der Eule', text: bridge.riddle });
    if (bridge?.hint)
      list.push({ key: `bridge-hint:${bridge.hint}`, title: 'Hinweis der Eule', text: bridge.hint });
    for (const item of this.fork()?.state()?.hints ?? [])
      list.push({ key: `fork:${item.path}:${item.text}`, title: 'Entdeckter Hinweis', text: item.text });
    const finale = this.finale()?.state()?.text;
    if (finale)
      list.push({ key: `finale:${finale}`, title: 'Das Licht im Düsterwald · Abschluss', text: finale });
    const hidden = this.dismissed();
    return list.filter((notice) => !hidden.has(notice.key));
  });

  private readonly table = inject(TableService);
  private readonly worlds = inject(WorldService);
  private readonly diceRolls = inject(DiceRollService);
  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private readonly board = viewChild<ElementRef<HTMLElement>>('board');
  private version = 0;
  private request = 0;
  private stopWorld?: () => void;
  private fadeTimer?: ReturnType<typeof setTimeout>;
  private toastTimer?: ReturnType<typeof setTimeout>;
  private expiryTimer?: ReturnType<typeof setInterval>;
  private lastSceneKey = '';
  private zoomValue = MIN_ZOOM;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinch?: { distance: number; zoom: number };
  private panning = false;
  private tap?: { id: number; x: number; y: number; at: number };
  private destroyed = false;

  constructor() {
    void this.start();
    effect(() => {
      // Nach einem Szenen- oder Kartenwechsel beginnt die Ansicht wieder unvergrößert
      const scene = this.shown()?.campaignScene;
      const view = this.mapView();
      untracked(() => {
        if (scene && view) this.applyZoom(MIN_ZOOM);
      });
    });
  }

  private async start(): Promise<void> {
    try {
      const token = tokenFromHash(location.hash);
      if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
      const session = token ? await this.table.claim(token) : await this.table.current();
      if (this.destroyed) return;
      if (!session || session.expiresAt.getTime() <= Date.now()) {
        this.fail(
          session ? 'expired' : 'invalid',
          session ? 'Die Kopplung ist abgelaufen.' : 'Dieses Gerät ist nicht mit einem Tisch verbunden.',
        );
        return;
      }
      this.session.set(session);
      this.phase.set(this.fullscreen.active() ? 'ready' : 'start');
      if (this.phase() === 'ready') void this.wakeLock.acquire();
      this.expiryTimer = setInterval(() => this.checkExpiry(), 30_000);
      await this.connect(session);
    } catch (error) {
      if (this.destroyed) return;
      console.error('Tisch konnte nicht gekoppelt werden:', error);
      this.fail('invalid', 'Der QR-Code ist ungültig oder abgelaufen. Bitte hole dir einen neuen von der Spielleitung.');
    }
  }

  private fail(phase: Phase, message: string): void {
    this.phase.set(phase);
    this.message.set(message);
    this.stopWatching();
    void this.wakeLock.release();
  }

  private checkExpiry(): void {
    const session = this.session();
    if (session && session.expiresAt.getTime() <= Date.now()) {
      this.fail('expired', 'Die Kopplung ist nach 24 Stunden abgelaufen.');
    }
  }

  protected async begin(): Promise<void> {
    await this.fullscreen.enter();
    await this.wakeLock.acquire();
    this.phase.set('ready');
  }

  private async connect(session: TableSession): Promise<void> {
    this.stopWatching();
    const version = ++this.version;
    this.connection.set('connecting');
    try {
      await Promise.all([this.refresh(session, version), this.refreshDice(session, version)]);
      if (this.destroyed || version !== this.version) return;
      const observer = {
        onChange: () => {
          void this.refresh(session, version);
          void this.refreshDice(session, version);
        },
        onConnection: (status: ParticipantConnection) => {
          if (version === this.version) this.connection.set(status);
        },
      };
      const stop = await this.worlds.watch(session.roomId, observer);
      if (this.destroyed || version !== this.version) stop();
      else this.stopWorld = stop;
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('Tisch konnte nicht verbunden werden:', error);
      this.connection.set('disconnected');
    }
  }

  protected reconnect(): void {
    const session = this.session();
    if (session) void this.connect(session);
  }

  // Nach Standby oder Netzwechsel baut der Tisch die Verbindung selbst wieder auf
  protected recover(): void {
    if (document.visibilityState === 'visible' && this.phase() === 'ready' && this.connection() !== 'connected')
      this.reconnect();
  }

  private stopWatching(): void {
    this.version++;
    this.request++;
    this.stopWorld?.();
    this.stopWorld = undefined;
  }

  private async refresh(session: TableSession, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.request;
    try {
      const [world, state] = await Promise.all([
        this.worlds.load(session.roomCode),
        this.table.state(session.roomCode),
      ]);
      if (this.destroyed || version !== this.version || request !== this.request) return;
      this.tableState.set(state);
      // Wird ein Hinweis ausgeblendet, darf derselbe Text später wieder erscheinen
      if (!state.hint) {
        this.dismissed.update((set) => new Set([...set].filter((key) => !key.startsWith('hint:'))));
      }
      this.applyWorld(world);
    } catch (error) {
      if (this.destroyed || version !== this.version || request !== this.request) return;
      console.error('Tischdaten konnten nicht geladen werden:', error);
      if (!(await this.stillCoupled())) {
        this.fail('ended', 'Die Spielleitung hat diesen Tisch getrennt.');
        return;
      }
      this.connection.set('disconnected');
    }
  }

  private async stillCoupled(): Promise<boolean> {
    try {
      return (await this.table.current()) !== null;
    } catch {
      return true;
    }
  }

  private async refreshDice(session: TableSession, version: number): Promise<void> {
    try {
      const state = await this.diceRolls.load(session.roomCode);
      if (this.destroyed || version !== this.version) return;
      this.dice.set(state.roll);
    } catch (error) {
      if (!this.destroyed && version === this.version)
        console.error('Würfelstatus konnte am Tisch nicht geladen werden:', error);
    }
  }

  private applyWorld(world: GameWorld): void {
    const previous = this.world();
    this.world.set(world);
    const changedScene =
      previous?.campaignScene !== world.campaignScene ||
      previous?.sharedMapViewVersion !== world.sharedMapViewVersion;
    if (changedScene) this.mapView.set(world.sharedMapView);
    const key = world.campaignScene;
    const current = this.shown();
    if (!current || key === this.lastSceneKey) {
      this.lastSceneKey = key;
      this.shown.set(world);
      return;
    }
    // Weiches Überblenden: erst ausblenden, dann die neue Szene einblenden
    this.lastSceneKey = key;
    clearTimeout(this.fadeTimer);
    this.fading.set(true);
    this.fadeTimer = setTimeout(() => {
      this.shown.set(this.world());
      this.fading.set(false);
    }, FADE_MS);
  }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab);
    this.confirmLeave.set(false);
  }

  protected setMapView(view: 'region' | 'detail'): void {
    this.mapView.set(view);
  }

  protected selectPlayer(id: string): void {
    this.activePlayer.update((current) => (current === id ? null : id));
  }

  protected needPlayer(): void {
    this.showToast('Tippe zuerst eine Figur an.');
  }

  protected showToast(text: string): void {
    this.toast.set(text);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 5000);
  }

  protected dismiss(key: string): void {
    this.dismissed.update((set) => new Set(set).add(key));
  }

  protected async toggleFullscreen(): Promise<void> {
    await this.fullscreen.toggle();
  }

  protected async leave(): Promise<void> {
    if (!this.confirmLeave()) {
      this.confirmLeave.set(true);
      return;
    }
    try {
      await this.table.leave();
    } catch (error) {
      console.error('Tisch konnte nicht getrennt werden:', error);
    }
    await this.fullscreen.exit();
    this.fail('ended', 'Dieser Tisch ist getrennt. Scanne den QR-Code erneut, um ihn zu verbinden.');
  }

  protected zoomBy(factor: number): void {
    const view = this.viewport()?.nativeElement;
    if (!view) return;
    this.applyZoom(this.zoomValue * factor, view.clientWidth / 2, view.clientHeight / 2);
  }

  protected resetZoom(): void {
    this.applyZoom(MIN_ZOOM);
  }

  protected onWheel(event: WheelEvent): void {
    const view = this.viewport()?.nativeElement;
    if (!view) return;
    event.preventDefault();
    const rect = view.getBoundingClientRect();
    this.applyZoom(
      this.zoomValue * Math.exp(-event.deltaY * 0.0015),
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.target instanceof Element && event.target.closest('button')) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    if (this.pointers.size === 2) {
      this.pinch = { distance: this.pointerDistance(), zoom: this.zoomValue };
      this.panning = false;
      this.tap = undefined;
    } else if (this.pointers.size === 1) {
      this.panning = true;
      this.tap = { id: event.pointerId, x: event.clientX, y: event.clientY, at: Date.now() };
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    const previous = this.pointers.get(event.pointerId);
    const view = this.viewport()?.nativeElement;
    if (!previous || !view) return;
    const next = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, next);
    if (this.tap && Math.hypot(next.x - this.tap.x, next.y - this.tap.y) > TAP_SLOP) this.tap = undefined;
    if (this.pointers.size === 2 && this.pinch) {
      const [a, b] = [...this.pointers.values()];
      const rect = view.getBoundingClientRect();
      this.applyZoom(
        (this.pinch.zoom * this.pointerDistance()) / Math.max(1, this.pinch.distance),
        (a.x + b.x) / 2 - rect.left,
        (a.y + b.y) / 2 - rect.top,
      );
    } else if (this.panning && this.pointers.size === 1) {
      view.scrollLeft -= next.x - previous.x;
      view.scrollTop -= next.y - previous.y;
    }
  }

  protected onPointerEnd(event: PointerEvent): void {
    const tap = this.tap;
    this.tap = undefined;
    this.pointers.delete(event.pointerId);
    this.pinch = undefined;
    this.panning = this.pointers.size === 1;
    // Ein kurzes Tippen ohne Wischen auf der freien Karte geht an die (unsichtbaren) Szenenzonen
    if (
      event.type === 'pointerup' &&
      tap?.id === event.pointerId &&
      Date.now() - tap.at < TAP_MS &&
      !(event.target instanceof Element && event.target.closest('button'))
    ) {
      void this.tokenMap()?.tapAt(event.clientX, event.clientY);
    }
  }

  private pointerDistance(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 1;
  }

  // Der Zoom liegt als CSS-Variable am Ausschnitt; Figuren behalten ihre (größere) Tischgröße
  private applyZoom(next: number, cx = 0, cy = 0): void {
    const view = this.viewport()?.nativeElement;
    if (!view) return;
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
    const board = this.board()?.nativeElement;
    const fx = board && board.offsetWidth ? (view.scrollLeft + cx) / board.offsetWidth : 0;
    const fy = board && board.offsetHeight ? (view.scrollTop + cy) / board.offsetHeight : 0;
    this.zoomValue = zoom;
    view.style.setProperty('--zoom', String(zoom));
    if (!board) return;
    if (zoom === MIN_ZOOM) {
      view.scrollLeft = 0;
      view.scrollTop = 0;
    } else {
      view.scrollLeft = fx * board.offsetWidth - cx;
      view.scrollTop = fy * board.offsetHeight - cy;
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopWatching();
    clearTimeout(this.fadeTimer);
    clearTimeout(this.toastTimer);
    clearInterval(this.expiryTimer);
    void this.wakeLock.release();
  }
}

import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { forestPaths } from '../../../core/campaign/forest-fork.service';
import { glowMushroomPositions, GlowMushroomId } from '../../../core/campaign/glow-mushrooms.service';
import { TableService } from '../../../core/table/table.service';
import { SceneZonesService } from '../../../core/scene/scene-zones.service';
import { GameRoom } from '../../../core/rooms/game-room.service';
import { MapTokensService, TokenMap } from '../../../core/world/map-tokens.service';
import { NpcTokensService } from '../../../core/world/npc-tokens.service';
import { ParticipantConnection } from '../../../core/rooms/participants.service';
import { ForestForkView } from '../forest-fork/forest-fork';
import { GlowMushroomsView } from '../glow-mushrooms/glow-mushrooms';
import { MapFrame } from '../map-frame/map-frame';
import { OwlBridgeView } from '../owl-bridge/owl-bridge';

interface DisplayToken {
  kind: 'player' | 'npc';
  id: string;
  name: string;
  x: number;
  y: number;
}

export const mapImages: Record<TokenMap, { src: string; alt: string; caption: string }> = {
  tavern: {
    src: 'maps/taverne-2-5d.png',
    alt: 'Düstere Taverne in isometrischer Ansicht mit Kamin, Tresen und leuchtender Rune an der Eingangstür',
    caption: 'Tavernenkarte · Prototyp',
  },
  hut: {
    src: 'maps/baba-jaga-huette-2-5d.png',
    alt: 'Düsterer, magischer 2,5D-Innenraum von Baba Jagas Hütte mit Herdfeuer, Kessel, Kräuterregalen und Mondfenster',
    caption: 'Baba Jagas Hütte · Innenansicht',
  },
  forest_edge: {
    src: 'maps/waldrand-2-5d.png',
    alt: 'Waldweg mit Spuren im Schlamm, Pflanzen und Bäumen nach dem Regen',
    caption: 'Spuren am Waldrand',
  },
  forest_encounter: {
    src: 'maps/waldkampf-2-5d.png',
    alt: 'Düstere Waldlichtung mit einem Waldweg, alten Bäumen und Laternen',
    caption: 'Lichtung im Düsterwald',
  },
  forest_fork: {
    src: 'maps/weggabelung-2-5d.png',
    alt: 'Weggabelung im düsteren Wald mit mehreren Pfaden',
    caption: 'Die Weggabelung',
  },
  owl_bridge: {
    src: 'maps/steinbruecke-2-5d.png',
    alt: 'Steinbrücke über einen Waldfluss mit einer steinernen Eule und Laternen',
    caption: 'Steinbrücke',
  },
  glow_mushrooms: {
    src: 'maps/gluehpilze-2-5d.png',
    alt: 'Magische Waldlichtung mit leuchtenden Pilzen, einem Baumstamm und einem Teich',
    caption: 'Die Glühpilze',
  },
};

@Component({
  selector: 'app-token-map',
  imports: [ForestForkView, GlowMushroomsView, OwlBridgeView, MapFrame, NgTemplateOutlet],
  templateUrl: './token-map.html',
  styleUrl: './token-map.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenMapView implements OnDestroy {
  readonly room = input.required<GameRoom>();
  readonly roomId = input.required<string>();
  readonly userId = input.required<string>();
  readonly map = input.required<TokenMap>();
  /** Karte hinter dem Schieferrahmen; projizierter Inhalt erscheint direkt unter der Karte. */
  readonly framed = input(false);
  /** Name des aktuellen Ortes für die Plakette im Rahmen-Modus. */
  readonly place = input('');
  /** Tisch-Tablet: nur die Karte, Texte der Szenen-Bausteine laufen unsichtbar im Hintergrund. */
  readonly table = input(false);
  readonly tableMoves = input(true);
  /** Figur, für die am Tisch Gegenstände eingesammelt werden. */
  readonly activePlayer = input<string | null>(null);
  readonly playerSelected = output<string>();
  readonly playerNeeded = output<void>();
  /** Ein NSC wurde angetippt (Spieler und Tisch; die Spielleitung bewegt NSC stattdessen). */
  readonly npcSelected = output<string>();
  /** Private Rückmeldung zu einem Tipp auf die Karte (nur für dieses Gerät). */
  readonly sceneMessage = output<string>();

  private readonly service = inject(MapTokensService);
  private readonly tableService = inject(TableService);
  private readonly zones = inject(SceneZonesService);
  private readonly surfaceElement = viewChild<ElementRef<HTMLElement>>('surface');
  private tapping = false;
  private readonly npcs = inject(NpcTokensService);
  private version = 0;
  private request = 0;
  private npcRequest = 0;
  private focused = false;
  protected readonly focus = signal({ x: 50, y: 50 });
  private stopWatching?: () => void;
  private stopWatchingNpcs?: () => void;
  private drag?: { pointerId: number; token: DisplayToken };
  private readonly playerTokens = signal<DisplayToken[]>([]);
  private readonly npcTokens = signal<DisplayToken[]>([]);
  protected readonly tokens = computed(() => [...this.playerTokens(), ...this.npcTokens()]);
  protected readonly connection = signal<ParticipantConnection>('connecting');
  protected readonly npcConnection = signal<ParticipantConnection>('connecting');
  protected readonly error = signal('');
  protected readonly npcError = signal('');
  protected readonly saving = signal(false);
  protected readonly fork = viewChild(ForestForkView);
  protected readonly bridge = viewChild(OwlBridgeView);
  protected readonly mushrooms = viewChild(GlowMushroomsView);
  protected readonly mushroomPositions = glowMushroomPositions;
  protected readonly forestPaths = forestPaths;
  protected readonly preview = signal<{
    kind: DisplayToken['kind'];
    id: string;
    x: number;
    y: number;
  } | null>(null);

  protected mapImage() {
    return mapImages[this.map()];
  }

  constructor() {
    effect((onCleanup) => {
      const roomId = this.roomId();
      const map = this.map();
      const version = ++this.version;
      untracked(() => {
        this.npcTokens.set([]);
        this.npcError.set('');
        void this.connect(roomId, map, version);
        if (this.hasNpcs(map)) void this.connectNpcs(roomId, map, version);
      });
      onCleanup(() => {
        this.version++;
        this.request++;
        this.npcRequest++;
        this.stopWatching?.();
        this.stopWatching = undefined;
        this.stopWatchingNpcs?.();
        this.stopWatchingNpcs = undefined;
        this.drag = undefined;
        this.preview.set(null);
      });
    });
  }

  private async connect(roomId: string, map: TokenMap, version: number): Promise<void> {
    this.playerTokens.set([]);
    this.focused = false;
    this.focus.set({ x: 50, y: 50 });
    this.error.set('');
    this.saving.set(false);
    this.connection.set('connecting');
    try {
      const stop = await this.service.watch(roomId, {
        onChange: () => void this.refresh(roomId, map, version),
        onConnection: (status) => {
          if (version === this.version) this.connection.set(status);
        },
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
      if (version === this.version) await this.refresh(roomId, map, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Figuren konnten nicht verbunden werden:', error);
      this.connection.set('disconnected');
      this.error.set('Die Figuren konnten nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  private async refresh(roomId: string, map: TokenMap, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.request;
    try {
      const tokens = await this.service.load(roomId, map);
      if (version !== this.version || request !== this.request) return;
      this.playerTokens.set(
        tokens.map((token) => ({
          kind: 'player',
          id: token.userId,
          name: token.name,
          x: token.x,
          y: token.y,
        })),
      );
      // Die Karte zentriert sich einmal auf die eigene Figur und springt danach nicht mehr mit
      if (!this.focused) {
        const own = tokens.find((token) => token.userId === this.userId());
        if (own) {
          this.focus.set({ x: own.x, y: own.y });
          this.focused = true;
        }
      }
      this.error.set('');
    } catch (error) {
      if (version !== this.version || request !== this.request) return;
      console.error('Figuren konnten nicht geladen werden:', error);
      this.playerTokens.set([]);
      this.error.set('Die Figuren konnten nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  private async connectNpcs(roomId: string, map: TokenMap, version: number): Promise<void> {
    this.npcTokens.set([]);
    this.npcError.set('');
    this.npcConnection.set('connecting');
    try {
      const stop = await this.npcs.watch(roomId, {
        onChange: () => void this.refreshNpcs(roomId, map, version),
        onConnection: (status) => {
          if (version === this.version) this.npcConnection.set(status);
        },
      });
      if (version !== this.version) stop();
      else this.stopWatchingNpcs = stop;
      if (version === this.version) await this.refreshNpcs(roomId, map, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('NSC-Figuren konnten nicht verbunden werden:', error);
      this.npcConnection.set('disconnected');
      this.npcError.set('Die NSC-Figuren konnten nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  private async refreshNpcs(roomId: string, map: TokenMap, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.npcRequest;
    try {
      const tokens = await this.npcs.load(roomId, map, true);
      if (version !== this.version || request !== this.npcRequest) return;
      this.npcTokens.set(
        tokens.map((token) => ({
          kind: 'npc',
          id: token.key,
          name: token.name,
          x: token.x,
          y: token.y,
        })),
      );
      this.npcError.set('');
    } catch (error) {
      if (version !== this.version || request !== this.npcRequest) return;
      console.error('NSC-Figuren konnten nicht geladen werden:', error);
      this.npcTokens.set([]);
      this.npcError.set('Die NSC-Figuren konnten nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.stopWatchingNpcs?.();
    this.stopWatchingNpcs = undefined;
    const version = ++this.version;
    this.request++;
    this.npcRequest++;
    void this.connect(this.roomId(), this.map(), version);
    if (this.hasNpcs(this.map())) void this.connectNpcs(this.roomId(), this.map(), version);
  }

  protected hasNpcs(map: TokenMap): boolean {
    return map === 'tavern' || map === 'forest_encounter' || map === 'hut' || map === 'glow_mushrooms';
  }

  protected canMove(token: DisplayToken): boolean {
    if (this.table()) return token.kind === 'player' && this.tableMoves();
    return this.room().role === 'dm' || (token.kind === 'player' && token.id === this.userId());
  }

  // Ein kurzes Tippen auf die freie Karte; der Server entscheidet, ob dort eine (unsichtbare) Zone liegt
  protected tapMap(event: MouseEvent): void {
    if (this.table() || (event.target instanceof Element && event.target.closest('button'))) return;
    void this.tapAt(event.clientX, event.clientY);
  }

  /** Meldet einen Tipp an die Szenenzonen; am Tisch ruft der Tisch ihn selbst auf. */
  async tapAt(clientX: number, clientY: number): Promise<void> {
    if (this.room().role === 'dm' || this.tapping) return;
    const rect = this.surfaceElement()?.nativeElement.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    if (x < 0 || x > 100 || y < 0 || y > 100) return;
    const version = this.version;
    this.tapping = true;
    try {
      const result = await this.zones.tap(
        this.room().code,
        this.map(),
        Math.round(x * 10) / 10,
        Math.round(y * 10) / 10,
        this.table() ? this.activePlayer() : null,
      );
      if (version !== this.version) return;
      if (result.result === 'need_player') this.playerNeeded.emit();
      else if (result.result !== 'ok' && result.message) this.sceneMessage.emit(result.message);
    } catch (error) {
      console.error('Tippen auf die Karte fehlgeschlagen:', error);
    } finally {
      this.tapping = false;
    }
  }

  protected canSelect(token: DisplayToken): boolean {
    return token.kind === 'npc' ? this.room().role !== 'dm' : this.table();
  }

  protected selectToken(token: DisplayToken): void {
    if (token.kind === 'npc') {
      if (this.room().role !== 'dm') this.npcSelected.emit(token.id);
    } else if (this.table()) {
      this.playerSelected.emit(token.id);
    }
  }

  protected async collectMushroom(id: GlowMushroomId): Promise<void> {
    const view = this.mushrooms();
    if (!view) return;
    if (!this.table()) {
      await view.collect(id);
      return;
    }
    const player = this.activePlayer();
    if (!player) {
      this.playerNeeded.emit();
      return;
    }
    await view.collect(id, () => this.tableService.collectMushroom(this.room().code, id, player));
  }

  protected color(token: DisplayToken): string {
    if (token.kind === 'npc')
      return this.map() === 'forest_encounter' || this.map() === 'glow_mushrooms'
        ? 'hsl(278 46% 70%)'
        : 'hsl(190 45% 70%)';
    const index = this.playerTokens().findIndex((player) => player.id === token.id);
    return `hsl(${Math.round((index * 137.508 + 40) % 360)} 55% 70%)`;
  }

  protected symbol(token: DisplayToken): string {
    const number = token.kind === 'npc' ? token.name.match(/\s(\d+)$/)?.[1] : undefined;
    return token.name.charAt(0).toUpperCase() + (number ?? '');
  }

  protected position(token: DisplayToken): { x: number; y: number } {
    const preview = this.preview();
    return preview?.kind === token.kind && preview.id === token.id ? preview : token;
  }

  protected startDrag(event: PointerEvent, token: DisplayToken): void {
    if (!this.canMove(token) || this.saving() || !event.isPrimary || event.button !== 0) return;
    const element = event.currentTarget;
    if (!(element instanceof HTMLElement)) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    this.drag = { pointerId: event.pointerId, token };
    // Am Tisch bleibt die zuletzt bewegte Figur die gewählte
    if (this.table() && token.kind === 'player') this.playerSelected.emit(token.id);
    this.preview.set({ kind: token.kind, id: token.id, x: token.x, y: token.y });
  }

  protected dragTo(event: PointerEvent, mapElement: HTMLElement): void {
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;
    const rect = mapElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.preview.set({
      kind: this.drag.token.kind,
      id: this.drag.token.id,
      x: this.clamp(((event.clientX - rect.left) / rect.width) * 100),
      y: this.clamp(((event.clientY - rect.top) / rect.height) * 100),
    });
  }

  protected endDrag(event: PointerEvent, mapElement: HTMLElement): void {
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;
    this.dragTo(event, mapElement);
    const position = this.preview();
    const token = this.drag.token;
    this.drag = undefined;
    if (position) void this.save(token, position.x, position.y);
  }

  protected cancelDrag(event: PointerEvent): void {
    if (this.drag?.pointerId !== event.pointerId) return;
    this.drag = undefined;
    this.preview.set(null);
  }

  protected moveWithKey(event: KeyboardEvent, token: DisplayToken): void {
    if (!this.canMove(token) || this.saving()) return;
    const direction: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const delta = direction[event.key];
    if (!delta) return;
    event.preventDefault();
    const step = event.shiftKey ? 5 : 1;
    void this.save(
      token,
      this.clamp(token.x + delta[0] * step),
      this.clamp(token.y + delta[1] * step),
    );
  }

  private clamp(value: number): number {
    return Math.max(5, Math.min(95, Math.round(value * 10) / 10));
  }

  private async save(token: DisplayToken, x: number, y: number): Promise<void> {
    const version = this.version;
    const roomId = this.roomId();
    const map = this.map();
    if (token.kind === 'npc') this.npcRequest++;
    else this.request++;
    this.saving.set(true);
    this.error.set('');
    try {
      if (token.kind === 'npc') {
        await this.npcs.move(this.room().code, map, token.id, x, y);
      } else {
        await this.service.move(this.room().code, map, token.id, x, y);
      }
      if (version !== this.version) return;
      if (token.kind === 'npc') await this.refreshNpcs(roomId, map, version);
      else await this.refresh(roomId, map, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Figur konnte nicht bewegt werden:', error);
      this.error.set(
        'Die Figurenposition konnte nicht gespeichert werden. Bitte versuche es erneut.',
      );
    } finally {
      if (version === this.version) {
        this.preview.set(null);
        this.saving.set(false);
      }
    }
  }

  ngOnDestroy(): void {
    this.version++;
    this.request++;
    this.npcRequest++;
    this.stopWatching?.();
    this.stopWatchingNpcs?.();
  }
}

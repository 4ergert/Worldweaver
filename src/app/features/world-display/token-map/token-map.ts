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
import { GameRoom } from '../../../core/game-room.service';
import { MapToken, MapTokensService, TokenMap } from '../../../core/map-tokens.service';
import { ParticipantConnection } from '../../../core/participants.service';

const mapImages: Record<TokenMap, { src: string; alt: string; caption: string }> = {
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
  templateUrl: './token-map.html',
  styleUrl: './token-map.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenMapView implements OnDestroy {
  readonly room = input.required<GameRoom>();
  readonly roomId = input.required<string>();
  readonly userId = input.required<string>();
  readonly map = input.required<TokenMap>();

  private readonly service = inject(MapTokensService);
  private version = 0;
  private request = 0;
  private stopWatching?: () => void;
  private drag?: { pointerId: number; userId: string };
  protected readonly tokens = signal<MapToken[]>([]);
  protected readonly connection = signal<ParticipantConnection>('connecting');
  protected readonly error = signal('');
  protected readonly saving = signal(false);
  protected readonly preview = signal<{ userId: string; x: number; y: number } | null>(null);

  protected mapImage() {
    return mapImages[this.map()];
  }

  constructor() {
    effect((onCleanup) => {
      const roomId = this.roomId();
      const map = this.map();
      const version = ++this.version;
      untracked(() => void this.connect(roomId, map, version));
      onCleanup(() => {
        this.version++;
        this.request++;
        this.stopWatching?.();
        this.stopWatching = undefined;
        this.drag = undefined;
        this.preview.set(null);
      });
    });
  }

  private async connect(roomId: string, map: TokenMap, version: number): Promise<void> {
    this.tokens.set([]);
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
    const request = ++this.request;
    try {
      const tokens = await this.service.load(roomId, map);
      if (version !== this.version || request !== this.request) return;
      this.tokens.set(tokens);
      this.error.set('');
    } catch (error) {
      if (version !== this.version || request !== this.request) return;
      console.error('Figuren konnten nicht geladen werden:', error);
      this.tokens.set([]);
      this.error.set('Die Figuren konnten nicht geladen werden. Bitte versuche es erneut.');
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    const version = ++this.version;
    this.request++;
    void this.connect(this.roomId(), this.map(), version);
  }

  protected canMove(token: MapToken): boolean {
    return this.room().role === 'dm' || token.userId === this.userId();
  }

  protected color(userId: string): string {
    const index = this.tokens().findIndex((token) => token.userId === userId);
    return `hsl(${Math.round((index * 137.508 + 40) % 360)} 55% 70%)`;
  }

  protected position(token: MapToken): { x: number; y: number } {
    const preview = this.preview();
    return preview?.userId === token.userId ? preview : token;
  }

  protected startDrag(event: PointerEvent, token: MapToken): void {
    if (!this.canMove(token) || this.saving() || !event.isPrimary || event.button !== 0) return;
    const element = event.currentTarget;
    if (!(element instanceof HTMLElement)) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    this.drag = { pointerId: event.pointerId, userId: token.userId };
    this.preview.set({ userId: token.userId, x: token.x, y: token.y });
  }

  protected dragTo(event: PointerEvent, mapElement: HTMLElement): void {
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;
    const rect = mapElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.preview.set({
      userId: this.drag.userId,
      x: this.clamp(((event.clientX - rect.left) / rect.width) * 100),
      y: this.clamp(((event.clientY - rect.top) / rect.height) * 100),
    });
  }

  protected endDrag(event: PointerEvent, mapElement: HTMLElement): void {
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;
    this.dragTo(event, mapElement);
    const position = this.preview();
    this.drag = undefined;
    if (position) void this.save(position.userId, position.x, position.y);
  }

  protected cancelDrag(event: PointerEvent): void {
    if (this.drag?.pointerId !== event.pointerId) return;
    this.drag = undefined;
    this.preview.set(null);
  }

  protected moveWithKey(event: KeyboardEvent, token: MapToken): void {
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
      token.userId,
      this.clamp(token.x + delta[0] * step),
      this.clamp(token.y + delta[1] * step),
    );
  }

  private clamp(value: number): number {
    return Math.max(5, Math.min(95, Math.round(value * 10) / 10));
  }

  private async save(userId: string, x: number, y: number): Promise<void> {
    const version = this.version;
    const roomId = this.roomId();
    const map = this.map();
    this.request++;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.service.move(this.room().code, map, userId, x, y);
      if (version !== this.version) return;
      await this.refresh(roomId, map, version);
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
    this.stopWatching?.();
  }
}

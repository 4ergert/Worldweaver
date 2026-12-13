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
import { CharactersService, DmCharacter } from '../../../core/characters/characters.service';
import {
  NpcInteractionService,
  NpcProfile,
  NpcSummary,
} from '../../../core/npc/npc-interaction.service';
import { NpcAnnouncementView } from '../../npc/npc-announcement';

interface TopicDraft {
  id: string | null;
  question: string;
  answer: string;
  released: boolean;
}

interface GiftDraft {
  id: string | null;
  name: string;
  quantity: number;
}

/** Pflegt die Texte der NSC, gibt Fragen frei und übergibt Gegenstände an Spielfiguren. */
@Component({
  selector: 'app-npc-manager',
  imports: [NpcAnnouncementView],
  templateUrl: './npc-manager.html',
  styleUrl: './npc-manager.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NpcManager implements OnDestroy {
  readonly roomCode = input.required<string>();

  protected readonly npcs = signal<NpcSummary[]>([]);
  protected readonly selected = signal<string | null>(null);
  protected readonly profile = signal<NpcProfile | null>(null);
  protected readonly players = signal<DmCharacter[]>([]);
  protected readonly target = signal('');
  protected readonly role = signal('');
  protected readonly description = signal('');
  protected readonly topicDraft = signal<TopicDraft | null>(null);
  protected readonly giftDraft = signal<GiftDraft | null>(null);
  protected readonly busy = signal(false);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  private readonly service = inject(NpcInteractionService);
  private readonly characters = inject(CharactersService);
  private version = 0;
  private noticeTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const code = this.roomCode();
      const version = ++this.version;
      untracked(() => void this.load(code, version));
    });
  }

  private async load(code: string, version: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.profile.set(null);
    this.selected.set(null);
    try {
      const [list, players] = await Promise.all([
        this.service.list(code),
        this.characters.loadForDm(code),
      ]);
      if (version !== this.version) return;
      this.npcs.set(list.npcs);
      this.players.set(players);
      this.target.set(players[0]?.playerId ?? '');
      const first = list.npcs[0]?.key ?? null;
      if (first) await this.select(first);
    } catch (error) {
      if (version !== this.version) return;
      console.error('NSC-Verwaltung konnte nicht geladen werden:', error);
      this.error.set('Die NSC konnten nicht geladen werden. Bitte lade die Seite erneut.');
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }

  protected async select(key: string): Promise<void> {
    const version = this.version;
    this.selected.set(key);
    this.topicDraft.set(null);
    this.giftDraft.set(null);
    await this.reload(key, version);
  }

  private async reload(key: string, version: number): Promise<void> {
    try {
      const profile = await this.service.profile(this.roomCode(), key);
      if (version !== this.version || this.selected() !== key) return;
      this.profile.set(profile);
      this.role.set(profile.role);
      this.description.set(profile.description);
    } catch (error) {
      if (version !== this.version) return;
      console.error('NSC konnte nicht geladen werden:', error);
      this.error.set('Dieser NSC konnte nicht geladen werden.');
    }
  }

  protected value(event: Event): string {
    const target = event.target;
    return target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
      ? target.value
      : '';
  }

  protected checked(event: Event): boolean {
    return event.target instanceof HTMLInputElement && event.target.checked;
  }

  protected saveProfile(): Promise<void> {
    return this.run(
      (key) => this.service.saveProfile(this.roomCode(), key, this.role(), this.description()),
      'Die NSC-Karte konnte nicht gespeichert werden. Bitte versuche es erneut.',
      'NSC-Karte gespeichert.',
    );
  }

  protected newTopic(): void {
    this.topicDraft.set({ id: null, question: '', answer: '', released: false });
  }

  protected editTopic(id: string, question: string, answer: string, released: boolean): void {
    this.topicDraft.set({ id, question, answer, released });
  }

  protected patchTopic(patch: Partial<TopicDraft>): void {
    this.topicDraft.update((draft) => (draft ? { ...draft, ...patch } : draft));
  }

  protected saveTopic(): Promise<void> {
    const draft = this.topicDraft();
    if (!draft) return Promise.resolve();
    return this.run(
      async (key) => {
        await this.service.saveTopic(
          this.roomCode(), key, draft.id, draft.question, draft.answer, draft.released,
        );
        this.topicDraft.set(null);
      },
      'Die Frage konnte nicht gespeichert werden. Bitte versuche es erneut.',
    );
  }

  protected setReleased(topicId: string, released: boolean): Promise<void> {
    return this.run(
      () => this.service.setTopicReleased(this.roomCode(), topicId, released),
      'Die Freigabe konnte nicht gespeichert werden. Bitte versuche es erneut.',
    );
  }

  protected deleteTopic(topicId: string): Promise<void> {
    return this.run(
      () => this.service.deleteTopic(this.roomCode(), topicId),
      'Die Frage konnte nicht gelöscht werden. Bitte versuche es erneut.',
    );
  }

  protected newGift(): void {
    this.giftDraft.set({ id: null, name: '', quantity: 1 });
  }

  protected editGift(id: string, name: string, quantity: number): void {
    this.giftDraft.set({ id, name, quantity });
  }

  protected patchGift(patch: Partial<GiftDraft>): void {
    this.giftDraft.update((draft) => (draft ? { ...draft, ...patch } : draft));
  }

  protected saveGift(): Promise<void> {
    const draft = this.giftDraft();
    if (!draft) return Promise.resolve();
    return this.run(
      async (key) => {
        await this.service.saveGift(this.roomCode(), key, draft.id, draft.name, draft.quantity);
        this.giftDraft.set(null);
      },
      'Der Gegenstand konnte nicht gespeichert werden. Bitte versuche es erneut.',
    );
  }

  protected deleteGift(giftId: string): Promise<void> {
    return this.run(
      () => this.service.deleteGift(this.roomCode(), giftId),
      'Der Gegenstand konnte nicht gelöscht werden. Bitte versuche es erneut.',
    );
  }

  protected give(giftId: string): Promise<void> {
    const player = this.target();
    if (!player) {
      this.error.set('Wähle zuerst eine Spielfigur aus.');
      return Promise.resolve();
    }
    return this.run(
      () => this.service.give(this.roomCode(), giftId, player),
      'Die Übergabe ist fehlgeschlagen. Die Figur braucht einen Charakter in der Gruppe.',
      'Gegenstand übergeben.',
    );
  }

  private async run(
    action: (key: string) => Promise<void>,
    failure: string,
    success = '',
  ): Promise<void> {
    const key = this.selected();
    if (!key || this.busy()) return;
    const version = this.version;
    this.busy.set(true);
    this.error.set('');
    try {
      await action(key);
      if (version !== this.version) return;
      await this.reload(key, version);
      if (success) {
        this.notice.set(success);
        clearTimeout(this.noticeTimer);
        this.noticeTimer = setTimeout(() => this.notice.set(''), 3000);
      }
    } catch (error) {
      if (version !== this.version) return;
      console.error('NSC-Aktion fehlgeschlagen:', error);
      this.error.set(failure);
    } finally {
      if (version === this.version) this.busy.set(false);
    }
  }

  ngOnDestroy(): void {
    this.version++;
    clearTimeout(this.noticeTimer);
  }
}

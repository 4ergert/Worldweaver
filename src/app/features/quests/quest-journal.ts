import {
  ChangeDetectionStrategy, Component, effect, inject, input, OnDestroy, signal, untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ParticipantConnection } from '../../core/rooms/participants.service';
import { Quest, QuestJournalService } from '../../core/gameplay/quest-journal.service';

@Component({
  selector: 'app-quest-journal',
  imports: [ReactiveFormsModule],
  templateUrl: './quest-journal.html',
  styleUrl: './quest-journal.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestJournalView implements OnDestroy {
  readonly roomCode = input.required<string>();
  readonly mode = input.required<'dm' | 'view'>();
  protected readonly quests = signal<Quest[] | null>(null);
  protected readonly connection = signal<ParticipantConnection>('connecting');
  protected readonly error = signal('');
  protected readonly saving = signal(false);
  protected readonly editing = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly removingId = signal<string | null>(null);
  protected readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    completed: new FormControl(false, { nonNullable: true }),
  });
  private readonly service = inject(QuestJournalService);
  private version = 0;
  private request = 0;
  private stopWatching?: () => void;

  constructor() {
    effect((onCleanup) => {
      const code = this.roomCode();
      const version = ++this.version;
      untracked(() => void this.connect(code, version));
      onCleanup(() => {
        this.version++;
        this.request++;
        this.stopWatching?.();
        this.stopWatching = undefined;
      });
    });
  }

  private async connect(code: string, version: number): Promise<void> {
    this.quests.set(null);
    this.error.set('');
    this.saving.set(false);
    this.editing.set(false);
    this.removingId.set(null);
    this.connection.set('connecting');
    try {
      const journal = await this.service.load(code);
      if (version !== this.version) return;
      this.quests.set(journal.quests);
      const stop = await this.service.watch(journal.roomId, {
        onChange: () => void this.refresh(code, version),
        onConnection: (status) => {
          if (version === this.version) this.connection.set(status);
        },
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
    } catch (error) {
      if (version !== this.version) return;
      console.error('Questtagebuch konnte nicht verbunden werden:', error);
      this.connection.set('disconnected');
      this.error.set('Das Questtagebuch konnte nicht geladen oder verbunden werden.');
    }
  }

  private async refresh(code: string, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.request;
    try {
      const journal = await this.service.load(code);
      if (version !== this.version || request !== this.request) return;
      this.quests.set(journal.quests);
      this.error.set('');
    } catch (error) {
      if (version !== this.version || request !== this.request) return;
      console.error('Questtagebuch konnte nicht aktualisiert werden:', error);
      this.error.set('Das Questtagebuch konnte nicht aktualisiert werden.');
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.request++;
    void this.connect(this.roomCode(), ++this.version);
  }

  protected reload(): void {
    void this.refresh(this.roomCode(), this.version);
  }

  protected edit(quest?: Quest): void {
    this.error.set('');
    this.removingId.set(null);
    this.editingId.set(quest?.id ?? null);
    this.form.setValue({
      title: quest?.title ?? '', description: quest?.description ?? '', completed: quest?.completed ?? false,
    });
    this.editing.set(true);
  }

  protected async save(): Promise<void> {
    if (this.mode() !== 'dm' || this.saving()) return;
    const { title, description, completed } = this.form.getRawValue();
    if (this.form.invalid || !title.trim()) {
      this.error.set('Bitte gib einen Titel mit höchstens 100 und eine Beschreibung mit höchstens 1000 Zeichen ein.');
      return;
    }
    const code = this.roomCode();
    const version = this.version;
    this.saving.set(true);
    this.error.set('');
    this.request++;
    try {
      await this.service.save(code, this.editingId(), title, description, completed);
      if (version !== this.version) return;
      this.editing.set(false);
      await this.refresh(code, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Quest konnte nicht gespeichert werden:', error);
      this.error.set('Die Quest konnte nicht gespeichert werden. Bitte versuche es erneut.');
    } finally {
      if (version === this.version) this.saving.set(false);
    }
  }

  protected async remove(quest: Quest): Promise<void> {
    if (this.mode() !== 'dm' || quest.automatic || this.saving()) return;
    const code = this.roomCode();
    const version = this.version;
    this.saving.set(true);
    this.error.set('');
    this.request++;
    try {
      await this.service.remove(code, quest.id);
      if (version !== this.version) return;
      this.removingId.set(null);
      if (this.editingId() === quest.id) this.editing.set(false);
      await this.refresh(code, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Quest konnte nicht gelöscht werden:', error);
      this.error.set('Die Quest konnte nicht gelöscht werden. Bitte versuche es erneut.');
    } finally {
      if (version === this.version) this.saving.set(false);
    }
  }

  ngOnDestroy(): void {
    this.version++;
    this.request++;
    this.stopWatching?.();
  }
}

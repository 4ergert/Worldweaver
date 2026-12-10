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
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { CharacterNotes, CharacterNotesService } from '../../../core/characters/character-notes.service';

@Component({
  selector: 'app-character-notes',
  imports: [ReactiveFormsModule],
  templateUrl: './character-notes.html',
  styleUrl: './character-notes.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CharacterNotesView implements OnDestroy {
  readonly roomCode = input.required<string>();
  protected readonly notes = signal<CharacterNotes | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly editing = signal(false);
  protected readonly conflict = signal(false);
  protected readonly error = signal('');
  protected readonly draft = new FormControl('', {
    nonNullable: true,
    validators: [Validators.maxLength(5000)],
  });
  private readonly service = inject(CharacterNotesService);
  private version = 0;

  constructor() {
    effect(() => {
      const code = this.roomCode();
      untracked(() => void this.load(code));
    });
  }

  protected async load(code: string): Promise<void> {
    const version = ++this.version;
    this.notes.set(null);
    this.loading.set(true);
    this.saving.set(false);
    this.editing.set(false);
    this.conflict.set(false);
    this.error.set('');
    this.draft.reset();
    try {
      const notes = await this.service.load(code);
      if (version === this.version) this.notes.set(notes);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Charakternotizen konnten nicht geladen werden:', error);
      this.error.set('Deine Notizen konnten nicht geladen werden. Bitte versuche es erneut.');
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }

  protected edit(): void {
    const notes = this.notes();
    if (!notes) return;
    this.draft.setValue(notes.text);
    this.error.set('');
    this.conflict.set(false);
    this.editing.set(true);
  }

  protected async save(): Promise<void> {
    const notes = this.notes();
    if (!notes || this.saving() || this.conflict()) return;
    if (this.draft.invalid) {
      this.error.set('Deine Notizen dürfen höchstens 5000 Zeichen enthalten.');
      return;
    }
    const version = this.version;
    const code = this.roomCode();
    this.saving.set(true);
    this.error.set('');
    try {
      const saved = await this.service.save(code, this.draft.value, notes.version);
      if (version !== this.version) return;
      this.notes.set(saved);
      this.editing.set(false);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Charakternotizen konnten nicht gespeichert werden:', error);
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P0001' &&
        'message' in error &&
        error.message === 'Character notes changed'
      ) {
        this.conflict.set(true);
        this.error.set(
          'Deine Notizen wurden anderswo geändert. Kopiere bei Bedarf deinen Entwurf und lade die gespeicherte Fassung.',
        );
      } else {
        this.error.set('Deine Notizen konnten nicht gespeichert werden. Bitte versuche es erneut.');
      }
    } finally {
      if (version === this.version) this.saving.set(false);
    }
  }

  ngOnDestroy(): void {
    this.version++;
  }
}

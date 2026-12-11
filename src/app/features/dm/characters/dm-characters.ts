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
import {
  CharactersService,
  DmCharacter,
  MAX_CHARACTER_LEVEL,
} from '../../../core/characters/characters.service';

@Component({
  selector: 'app-dm-characters',
  templateUrl: './dm-characters.html',
  styleUrl: './dm-characters.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DmCharacters implements OnDestroy {
  readonly roomCode = input.required<string>();
  protected readonly characters = signal<DmCharacter[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly levelBusy = signal(false);
  protected readonly maxLevel = MAX_CHARACTER_LEVEL;
  private readonly service = inject(CharactersService);
  private version = 0;
  private destroyed = false;

  constructor() {
    effect(() => {
      const code = this.roomCode();
      untracked(() => void this.load(code));
    });
  }

  protected async load(code: string): Promise<void> {
    const version = ++this.version;
    this.characters.set(null);
    this.error.set('');
    this.loading.set(true);
    try {
      const characters = await this.service.loadForDm(code);
      if (!this.destroyed && version === this.version) this.characters.set(characters);
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('Charaktere konnten nicht geladen werden:', error);
      this.error.set('Die Charaktere konnten nicht geladen werden. Bitte versuche es erneut.');
    } finally {
      if (!this.destroyed && version === this.version) this.loading.set(false);
    }
  }

  protected async changeLevel(character: DmCharacter, delta: number): Promise<void> {
    const level = character.level + delta;
    if (this.levelBusy() || level < 1 || level > MAX_CHARACTER_LEVEL) return;
    const code = this.roomCode();
    const version = this.version;
    this.levelBusy.set(true);
    this.error.set('');
    try {
      await this.service.setLevel(code, character.playerId, level);
      if (this.destroyed || version !== this.version) return;
      this.characters.update((list) =>
        list?.map((entry) => (entry.playerId === character.playerId ? { ...entry, level } : entry)) ?? null,
      );
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('Stufe konnte nicht geändert werden:', error);
      this.error.set('Die Stufe konnte nicht geändert werden. Bitte versuche es erneut.');
    } finally {
      this.levelBusy.set(false);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.version++;
  }
}

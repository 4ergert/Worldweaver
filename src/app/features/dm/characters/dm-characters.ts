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

  ngOnDestroy(): void {
    this.destroyed = true;
    this.version++;
  }
}

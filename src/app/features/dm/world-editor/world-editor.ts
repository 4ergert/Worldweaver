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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { WorldService } from '../../../core/world.service';

@Component({
  selector: 'app-world-editor',
  imports: [ReactiveFormsModule],
  templateUrl: './world-editor.html',
  styleUrl: './world-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorldEditor implements OnDestroy {
  readonly roomCode = input.required<string>();
  private readonly worlds = inject(WorldService);
  private version = 0;
  private destroyed = false;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly startLocation = signal('');
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(3000)],
    }),
  });

  constructor() {
    effect(() => {
      const code = this.roomCode();
      untracked(() => void this.load(code));
    });
  }

  protected async load(code: string): Promise<void> {
    const version = ++this.version;
    this.loading.set(true);
    this.loaded.set(false);
    this.error.set('');
    this.message.set('');
    try {
      const world = await this.worlds.load(code);
      if (this.destroyed || version !== this.version) return;
      this.form.reset({ name: world.name, description: world.description });
      this.startLocation.set(world.startLocation);
      this.loaded.set(true);
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('Welt konnte nicht geladen werden:', error);
      this.error.set('Die Welt konnte nicht geladen werden.');
    } finally {
      if (!this.destroyed && version === this.version) this.loading.set(false);
    }
  }

  protected async save(): Promise<void> {
    if (this.saving() || !this.loaded()) return;
    if (this.form.invalid || !this.form.controls.name.value.trim()) {
      this.error.set(
        'Bitte gib einen Weltnamen mit höchstens 100 Zeichen und eine Beschreibung mit höchstens 3000 Zeichen ein.',
      );
      return;
    }
    const version = this.version;
    const code = this.roomCode();
    const { name, description } = this.form.getRawValue();
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const world = await this.worlds.save(code, name, description);
      if (this.destroyed || version !== this.version) return;
      this.form.reset({ name: world.name, description: world.description });
      this.startLocation.set(world.startLocation);
      this.message.set('Die Welt wurde gespeichert.');
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('Welt konnte nicht gespeichert werden:', error);
      this.error.set('Die Welt konnte nicht gespeichert werden. Bitte versuche es erneut.');
    } finally {
      if (!this.destroyed) this.saving.set(false);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.version++;
  }
}

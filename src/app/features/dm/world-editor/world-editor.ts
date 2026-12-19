import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CoDmAccessError, CoDmService, ProposalKind } from '../../../core/campaign/co-dm.service';
import { WorldService } from '../../../core/world/world.service';

@Component({
  selector: 'app-world-editor',
  imports: [ReactiveFormsModule],
  templateUrl: './world-editor.html',
  styleUrl: './world-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorldEditor implements OnDestroy {
  readonly roomCode = input.required<string>();
  /** Zeigt nur die Welt-Karte, nur die KI-Karte oder beide. */
  readonly section = input<'all' | 'world' | 'ai'>('all');
  /** Ein Vorschlag wurde in die Weltbeschreibung übernommen. */
  readonly adopted = output<void>();
  private readonly worlds = inject(WorldService);
  private readonly coDm = inject(CoDmService);
  private version = 0;
  private destroyed = false;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly startLocation = signal('');
  protected readonly generating = signal(false);
  protected readonly hasProposal = signal(false);
  protected readonly proposalError = signal('');
  protected readonly localKey = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly proposal = new FormControl('', {
    nonNullable: true,
    validators: [Validators.maxLength(2000)],
  });
  protected readonly idea = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(1000)],
  });
  protected readonly kind = new FormControl<ProposalKind>('scene', { nonNullable: true });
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
    this.generating.set(false);
    this.hasProposal.set(false);
    this.proposalError.set('');
    this.proposal.reset();
    this.idea.reset();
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

  protected async suggest(): Promise<void> {
    if (this.generating() || !this.loaded()) return;
    if (this.idea.invalid || !this.idea.value.trim()) {
      this.proposalError.set('Bitte beschreibe deine Idee mit höchstens 1000 Zeichen.');
      return;
    }
    if (!this.localKey.value.trim()) {
      this.proposalError.set('Bitte gib den lokalen Zugangsschlüssel aus dem Terminal ein.');
      return;
    }
    const version = this.version;
    this.generating.set(true);
    this.proposalError.set('');
    try {
      const proposal = await this.coDm.suggest(
        this.roomCode(),
        this.kind.value,
        this.idea.value.trim(),
        this.localKey.value.trim(),
      );
      if (this.destroyed || version !== this.version) return;
      this.proposal.setValue(proposal);
      this.hasProposal.set(true);
    } catch (error) {
      if (this.destroyed || version !== this.version) return;
      console.error('KI-Vorschlag konnte nicht erstellt werden:', error);
      this.proposalError.set(
        error instanceof CoDmAccessError
          ? error.message
          : 'Der KI-Vorschlag konnte nicht erstellt werden. Bitte versuche es später erneut.',
      );
    } finally {
      if (!this.destroyed && version === this.version) this.generating.set(false);
    }
  }

  protected adoptProposal(): void {
    if (
      !this.loaded() ||
      this.saving() ||
      this.generating() ||
      this.proposal.invalid ||
      !this.proposal.value.trim()
    )
      return;
    const previous = this.form.controls.description.value;
    const next = [previous, this.proposal.value.trim()].filter(Boolean).join('\n\n');
    if (next.length > 3000) {
      this.proposalError.set(
        'Der Vorschlag passt nicht in die Weltbeschreibung (höchstens 3000 Zeichen).',
      );
      return;
    }
    this.form.controls.description.setValue(next);
    this.form.controls.description.markAsDirty();
    this.proposal.reset();
    this.hasProposal.set(false);
    this.proposalError.set('');
    this.message.set('Der Vorschlag wurde eingefügt. Speichere die Welt, um ihn zu übernehmen.');
    this.adopted.emit();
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

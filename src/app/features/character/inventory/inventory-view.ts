import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { InventoryItem, InventoryService } from '../../../core/characters/inventory.service';
import { ParticipantConnection } from '../../../core/rooms/participants.service';

const SLOT_COLUMNS = 4;
const MIN_SLOTS = 16;

@Component({
  selector: 'app-inventory',
  imports: [ReactiveFormsModule],
  templateUrl: './inventory-view.html',
  styleUrl: './inventory-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryView implements OnDestroy {
  readonly roomCode = input.required<string>();
  protected readonly items = signal<InventoryItem[] | null>(null);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly selected = computed<InventoryItem | null>(() => {
    const items = this.items() ?? [];
    return items.find((item) => item.id === this.selectedId()) ?? items.at(0) ?? null;
  });
  // Der Rucksack hat mindestens 16 Plätze und wächst zeilenweise
  protected readonly emptySlots = computed(() => {
    const count = this.items()?.length ?? 0;
    const total = Math.max(MIN_SLOTS, Math.ceil(count / SLOT_COLUMNS) * SLOT_COLUMNS);
    return Array.from({ length: total - count });
  });
  protected readonly connection = signal<ParticipantConnection>('connecting');
  protected readonly error = signal('');
  protected readonly saving = signal(false);
  protected readonly editing = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(80)],
    }),
    quantity: new FormControl<number | null>(1, [
      Validators.required,
      Validators.min(1),
      Validators.max(9999),
      Validators.pattern(/^\d+$/),
    ]),
  });
  private readonly service = inject(InventoryService);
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
    this.items.set(null);
    this.selectedId.set(null);
    this.error.set('');
    this.saving.set(false);
    this.editing.set(false);
    this.connection.set('connecting');
    try {
      const inventory = await this.service.load(code);
      if (version !== this.version) return;
      this.items.set(inventory.items);
      const stop = await this.service.watch(inventory.roomId, {
        onChange: () => void this.refresh(code, version),
        onConnection: (status) => {
          if (version === this.version) this.connection.set(status);
        },
      });
      if (version !== this.version) stop();
      else this.stopWatching = stop;
    } catch (error) {
      if (version !== this.version) return;
      console.error('Inventar konnte nicht verbunden werden:', error);
      this.connection.set('disconnected');
      this.error.set(
        'Das Inventar konnte nicht geladen oder verbunden werden. Bitte versuche es erneut.',
      );
    }
  }

  private async refresh(code: string, version: number): Promise<void> {
    if (version !== this.version) return;
    const request = ++this.request;
    try {
      const inventory = await this.service.load(code);
      if (version !== this.version || request !== this.request) return;
      this.items.set(inventory.items);
      this.error.set('');
    } catch (error) {
      if (version !== this.version || request !== this.request) return;
      console.error('Inventar konnte nicht geladen werden:', error);
      this.error.set('Das Inventar konnte nicht aktualisiert werden. Bitte versuche es erneut.');
    }
  }

  protected retry(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.request++;
    void this.connect(this.roomCode(), ++this.version);
  }

  protected select(item: InventoryItem): void {
    this.selectedId.set(item.id);
  }

  protected edit(item?: InventoryItem): void {
    this.error.set('');
    this.editingId.set(item?.id ?? null);
    this.form.setValue({ name: item?.name ?? '', quantity: item?.quantity ?? 1 });
    this.editing.set(true);
  }

  protected async save(): Promise<void> {
    if (this.saving()) return;
    const { name, quantity } = this.form.getRawValue();
    if (this.form.invalid || !name.trim() || quantity === null) {
      this.error.set('Bitte gib einen Namen und eine ganze Anzahl von 1 bis 9999 ein.');
      return;
    }
    const version = this.version;
    const code = this.roomCode();
    this.saving.set(true);
    this.error.set('');
    this.request++;
    try {
      await this.service.save(code, this.editingId(), name, quantity);
      if (version !== this.version) return;
      this.editing.set(false);
      await this.refresh(code, version);
    } catch (error) {
      if (version !== this.version) return;
      console.error('Gegenstand konnte nicht gespeichert werden:', error);
      this.error.set('Der Gegenstand konnte nicht gespeichert werden. Bitte versuche es erneut.');
    } finally {
      if (version === this.version) this.saving.set(false);
    }
  }

  protected async remove(item: InventoryItem): Promise<void> {
    if (this.saving()) return;
    const version = this.version;
    const code = this.roomCode();
    this.saving.set(true);
    this.error.set('');
    this.request++;
    try {
      await this.service.remove(code, item.id);
      if (version === this.version) {
        if (this.editingId() === item.id) this.editing.set(false);
        await this.refresh(code, version);
      }
    } catch (error) {
      if (version !== this.version) return;
      console.error('Gegenstand konnte nicht entfernt werden:', error);
      this.error.set('Der Gegenstand konnte nicht entfernt werden. Bitte versuche es erneut.');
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

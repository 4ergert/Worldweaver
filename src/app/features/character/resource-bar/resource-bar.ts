import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-resource-bar',
  templateUrl: './resource-bar.html',
  styleUrl: './resource-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResourceBar {
  readonly label = input.required<string>();
  readonly current = input<number | null>(null);
  readonly max = input<number | null>(null);
  readonly color = input<'red' | 'blue'>('red');

  protected readonly known = computed(() => this.current() !== null && this.max() !== null);
  protected readonly ratio = computed(() => {
    const current = this.current();
    const max = this.max();
    if (current === null || max === null || max <= 0) return 0;
    return Math.min(1, Math.max(0, current / max));
  });
  protected readonly text = computed(() => `${this.current() ?? '–'} / ${this.max() ?? '–'}`);
}

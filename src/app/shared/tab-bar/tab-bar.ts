import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface TabItem {
  id: string;
  label: string;
  /** Dateiname ohne Endung in img/nav/. */
  icon: string;
}

/** Untere Navigationsleiste: horizontal wischbar, zentriert den gewählten Tab. */
@Component({
  selector: 'app-tab-bar',
  templateUrl: './tab-bar.html',
  styleUrl: './tab-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabBar {
  readonly tabs = input.required<readonly TabItem[]>();
  readonly active = input.required<string>();
  readonly label = input('Bereiche');
  readonly selected = output<string>();

  protected select(id: string, event: Event): void {
    this.selected.emit(id);
    (event.currentTarget as HTMLElement | null)?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  }

  // Mausrad scrollt die Leiste seitwärts, solange sie überläuft
  protected scrollWithWheel(event: WheelEvent): void {
    const bar = event.currentTarget as HTMLElement;
    if (event.deltaX !== 0 || bar.scrollWidth <= bar.clientWidth) return;
    event.preventDefault();
    bar.scrollLeft += event.deltaY;
  }
}

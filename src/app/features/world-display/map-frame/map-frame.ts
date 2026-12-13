import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  untracked,
  viewChild,
} from '@angular/core';

/** Scroll-Position, die den Fokuspunkt (in Prozent der Karte) in die Mitte des Ausschnitts rückt. */
export function scrollTarget(
  layer: { width: number; height: number },
  view: { width: number; height: number },
  focus: { x: number; y: number },
): { left: number; top: number } {
  const clamp = (value: number, max: number) => Math.min(Math.max(0, max), Math.max(0, value));
  return {
    left: clamp((layer.width * focus.x) / 100 - view.width / 2, layer.width - view.width),
    top: clamp((layer.height * focus.y) / 100 - view.height / 2, layer.height - view.height),
  };
}

/**
 * Zeigt eine 3:2-Karte hinter einem Schieferrahmen. Der Rahmen liegt über der Karte,
 * sein Fenster ist transparent. Die Karte füllt den Ausschnitt und lässt sich per Wischen
 * verschieben; zu Beginn ist sie auf den Fokuspunkt zentriert.
 */
@Component({
  selector: 'app-map-frame',
  templateUrl: './map-frame.html',
  styleUrl: './map-frame.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapFrame {
  /** Fokuspunkt in Prozent der Karte. */
  readonly focusX = input(50);
  readonly focusY = input(50);
  /** Name des aktuellen Ortes für die Plakette über der Karte. */
  readonly place = input('');

  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private centered = false;

  constructor() {
    afterRenderEffect(() => {
      const focus = { x: this.focusX(), y: this.focusY() };
      untracked(() => this.center(focus));
    });
  }

  private center(focus: { x: number; y: number }): void {
    const view = this.viewport().nativeElement;
    const layer = view.firstElementChild;
    if (!(layer instanceof HTMLElement) || typeof view.scrollTo !== 'function') return;
    const target = scrollTarget(
      { width: layer.offsetWidth, height: layer.offsetHeight },
      { width: view.clientWidth, height: view.clientHeight },
      focus,
    );
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    view.scrollTo({ ...target, behavior: this.centered && !calm ? 'smooth' : 'instant' });
    this.centered = true;
  }
}

import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class FullscreenService {
  readonly supported = document.fullscreenEnabled === true;
  readonly active = signal(!!document.fullscreenElement);

  constructor() {
    document.addEventListener('fullscreenchange', () =>
      this.active.set(!!document.fullscreenElement),
    );
  }

  // Muss aus einer Nutzeraktion heraus aufgerufen werden, sonst lehnt der Browser ab.
  async enter(): Promise<void> {
    if (!this.supported || document.fullscreenElement) return;
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch (error) {
      console.warn('Vollbild konnte nicht aktiviert werden:', error);
    }
  }

  async exit(): Promise<void> {
    if (!document.fullscreenElement) return;
    try {
      await document.exitFullscreen();
    } catch (error) {
      console.warn('Vollbild konnte nicht beendet werden:', error);
    }
  }

  toggle(): Promise<void> {
    return document.fullscreenElement ? this.exit() : this.enter();
  }
}

import { Injectable, signal } from '@angular/core';

/** Hält den Bildschirm wach und holt die Sperre zurück, wenn der Tab wieder sichtbar wird. */
@Injectable({ providedIn: 'root' })
export class WakeLockService {
  readonly supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  readonly active = signal(false);
  private sentinel: WakeLockSentinel | null = null;
  private wanted = false;

  constructor() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      if (this.wanted && document.visibilityState === 'visible') void this.request();
    });
  }

  async acquire(): Promise<void> {
    this.wanted = true;
    await this.request();
  }

  async release(): Promise<void> {
    this.wanted = false;
    const sentinel = this.sentinel;
    this.sentinel = null;
    this.active.set(false);
    try {
      await sentinel?.release();
    } catch (error) {
      console.warn('Bildschirmsperre konnte nicht freigegeben werden:', error);
    }
  }

  private async request(): Promise<void> {
    if (!this.supported || this.sentinel) return;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      sentinel.addEventListener('release', () => {
        if (this.sentinel === sentinel) {
          this.sentinel = null;
          this.active.set(false);
        }
      });
      this.sentinel = sentinel;
      this.active.set(true);
    } catch (error) {
      console.warn('Bildschirm konnte nicht wachgehalten werden:', error);
    }
  }
}

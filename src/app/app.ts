import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private previousUserId: string | null | undefined;

  constructor() {
    effect(() => {
      if (!this.auth.ready()) return;
      const currentUserId = this.auth.user()?.id ?? null;
      const previous = this.previousUserId;
      this.previousUserId = currentUserId;
      const path = this.router.url.split('?')[0].split('#')[0];
      if (
        previous &&
        previous !== currentUserId &&
        path !== '/konto'
      ) {
        void this.router
          .navigateByUrl('/konto')
          .catch((error) => console.error('Kontoansicht konnte nicht geöffnet werden:', error));
      }
    });
  }

  protected readonly signOutError = signal('');

  protected async signOut(): Promise<void> {
    this.signOutError.set('');
    try {
      await this.auth.signOut();
    } catch (error) {
      console.error('Abmeldung fehlgeschlagen:', error);
      this.signOutError.set('Die Abmeldung ist fehlgeschlagen. Bitte versuche es erneut.');
    }
  }
}

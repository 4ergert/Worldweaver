import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from './core/auth/auth.service';

function ownsNavigation(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return path === '/charakter' || path === '/tisch' || path === '/spielleitung';
}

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
  // Die Spieleransicht und der Tisch bringen ihre eigene Navigation mit.
  protected readonly hideFooter = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => ownsNavigation(event.urlAfterRedirects)),
    ),
    { initialValue: ownsNavigation(this.router.url) },
  );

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

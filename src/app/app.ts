import { ChangeDetectionStrategy, Component, effect, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { SupabaseService } from './core/auth/supabase.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private previousUserId: string | null | undefined;
  protected readonly connectionStatus = signal<'checking' | 'connected' | 'error'>('checking');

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
        (path === '/spielleitung' || path === '/charakter')
      ) {
        void this.router
          .navigateByUrl('/konto')
          .catch((error) => console.error('Kontoansicht konnte nicht geöffnet werden:', error));
      }
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      await this.supabase.checkConnection();
      this.connectionStatus.set('connected');
    } catch (error) {
      console.error('Supabase-Verbindung fehlgeschlagen:', error);
      this.connectionStatus.set('error');
    }
  }
}

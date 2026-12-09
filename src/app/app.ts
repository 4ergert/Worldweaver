import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SupabaseService } from './core/supabase.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit {
  private readonly supabase = inject(SupabaseService);
  protected readonly connectionStatus = signal<'checking' | 'connected' | 'error'>('checking');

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

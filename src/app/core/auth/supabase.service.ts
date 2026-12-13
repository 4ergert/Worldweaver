import { Injectable } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from './supabase.config';

// Das Tisch-Tablet kann im selben Browser wie ein Spieler laufen, braucht aber eine eigene Anmeldung.
const isTableDevice = typeof location !== 'undefined' && /\/tisch\/?$/.test(location.pathname);

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
    auth: {
      detectSessionInUrl: false,
      ...(isTableDevice ? { storageKey: 'worldweaver-table-auth' } : {}),
    },
  });

  async checkConnection(): Promise<void> {
    const response = await fetch(`${supabaseConfig.url}/auth/v1/settings`, {
      headers: { apikey: supabaseConfig.publishableKey },
    });

    if (!response.ok) {
      throw new Error(`Supabase Auth API returned HTTP ${response.status}`);
    }
  }
}

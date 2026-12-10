import { Injectable } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from './supabase.config';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
    auth: { detectSessionInUrl: false },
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

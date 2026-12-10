import { TestBed } from '@angular/core/testing';
import { SupabaseService } from './supabase.service';
import { supabaseConfig } from './supabase.config';

describe('SupabaseService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prüft die Auth-API mit dem öffentlichen Schlüssel', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 200 }));
    const service = TestBed.inject(SupabaseService);

    await expect(service.checkConnection()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(`${supabaseConfig.url}/auth/v1/settings`, {
      headers: { apikey: supabaseConfig.publishableKey },
    });
  });

  it('meldet einen fehlgeschlagenen API-Aufruf', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }));
    const service = TestBed.inject(SupabaseService);

    await expect(service.checkConnection()).rejects.toThrow('HTTP 401');
  });
});

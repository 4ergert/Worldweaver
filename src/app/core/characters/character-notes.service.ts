import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';

export interface CharacterNotes {
  text: string;
  version: string;
}

function parseNotes(value: unknown): CharacterNotes {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('text' in value) ||
    typeof value.text !== 'string' ||
    [...value.text].length > 5000 ||
    !('version' in value) ||
    typeof value.version !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.version)
  ) {
    throw new Error('Ungültige Notizdaten vom Server.');
  }
  return { text: value.text, version: value.version };
}

@Injectable({ providedIn: 'root' })
export class CharacterNotesService {
  private readonly client = inject(SupabaseService).client;

  async load(code: string): Promise<CharacterNotes> {
    const { data, error } = await this.client.rpc('get_my_character_notes', { room_code: code });
    if (error) throw error;
    return parseNotes(data);
  }

  async save(code: string, text: string, version: string): Promise<CharacterNotes> {
    const { data, error } = await this.client.rpc('save_my_character_notes', {
      room_code: code,
      note_text: text,
      expected_version: version,
    });
    if (error) throw error;
    return parseNotes(data);
  }
}

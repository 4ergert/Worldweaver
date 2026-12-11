import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../auth/supabase.service';
import { InventoryItem, parseInventoryItems } from './inventory.service';

export const CHARACTER_SPECIES = [
  'Mensch',
  'Elf',
  'Zwerg',
  'Halbling',
  'Ork',
  'Gnom',
  'Drachengeborener',
  'Tiefling',
  'Halb-Elf',
  'Halb-Ork',
  'Aasimar',
  'Kenku',
] as const;
export const CHARACTER_CLASSES = [
  'Krieger',
  'Magier',
  'Waldläufer',
  'Schurke',
  'Kleriker',
  'Barde',
  'Hexenmeister',
  'Druide',
] as const;

export interface Character {
  name: string;
  species: string;
  characterClass: string;
  hpCurrent: number | null;
  hpMax: number | null;
  strength: number | null;
  dexterity: number | null;
  constitution: number | null;
  intelligence: number | null;
  wisdom: number | null;
  charisma: number | null;
}

export interface LoadedCharacter extends Character {
  level: number;
}

export interface DmCharacter extends LoadedCharacter {
  playerId: string;
  playerName: string;
  inventory: InventoryItem[];
}

export const MAX_CHARACTER_LEVEL = 20;

function parseLoadedCharacter(value: unknown): LoadedCharacter {
  const character = parseCharacter(value);
  if (
    typeof value !== 'object' ||
    value === null ||
    !('level' in value) ||
    typeof value.level !== 'number' ||
    !Number.isInteger(value.level) ||
    value.level < 1 ||
    value.level > MAX_CHARACTER_LEVEL
  )
    throw new Error('Ungültige Charakterdaten vom Server.');
  return { ...character, level: value.level };
}

function validStat(value: unknown, min = 0): value is number | null {
  return (
    value === null ||
    (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= 100)
  );
}

function parseCharacter(value: unknown): Character {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    [...value.name].length > 60 ||
    !('species' in value) ||
    typeof value.species !== 'string' ||
    !CHARACTER_SPECIES.some((species) => species === value.species) ||
    !('characterClass' in value) ||
    typeof value.characterClass !== 'string' ||
    !CHARACTER_CLASSES.some((characterClass) => characterClass === value.characterClass) ||
    !('hpCurrent' in value) ||
    !validStat(value.hpCurrent) ||
    !('hpMax' in value) ||
    !validStat(value.hpMax, 1) ||
    (value.hpCurrent !== null && value.hpMax !== null && value.hpCurrent > value.hpMax) ||
    !('strength' in value) ||
    !validStat(value.strength) ||
    !('dexterity' in value) ||
    !validStat(value.dexterity) ||
    !('constitution' in value) ||
    !validStat(value.constitution) ||
    !('intelligence' in value) ||
    !validStat(value.intelligence) ||
    !('wisdom' in value) ||
    !validStat(value.wisdom) ||
    !('charisma' in value) ||
    !validStat(value.charisma)
  )
    throw new Error('Ungültige Charakterdaten vom Server.');
  return {
    name: value.name,
    species: value.species,
    characterClass: value.characterClass,
    hpCurrent: value.hpCurrent,
    hpMax: value.hpMax,
    strength: value.strength,
    dexterity: value.dexterity,
    constitution: value.constitution,
    intelligence: value.intelligence,
    wisdom: value.wisdom,
    charisma: value.charisma,
  };
}

@Injectable({ providedIn: 'root' })
export class CharactersService {
  private readonly client = inject(SupabaseService).client;

  async load(code: string): Promise<LoadedCharacter | null> {
    const { data, error } = await this.client.rpc('get_my_character', { room_code: code });
    if (error) throw error;
    return data === null ? null : parseLoadedCharacter(data);
  }

  async save(code: string, character: Character): Promise<void> {
    const { error } = await this.client.rpc('save_my_character_details', {
      room_code: code,
      character_name: character.name.trim(),
      target_species: character.species,
      target_class: character.characterClass,
      target_hp_current: character.hpCurrent,
      target_hp_max: character.hpMax,
      target_strength: character.strength,
      target_dexterity: character.dexterity,
      target_constitution: character.constitution,
      target_intelligence: character.intelligence,
      target_wisdom: character.wisdom,
      target_charisma: character.charisma,
    });
    if (error) throw error;
  }

  async loadForDm(code: string): Promise<DmCharacter[]> {
    const { data, error } = await this.client.rpc('get_dm_characters', { room_code: code });
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('Ungültige Charakterliste vom Server.');
    return data.map((value: unknown) => {
      const character = parseLoadedCharacter(value);
      if (
        typeof value !== 'object' ||
        value === null ||
        !('playerName' in value) ||
        typeof value.playerName !== 'string' ||
        !value.playerName.trim() ||
        !('playerId' in value) ||
        typeof value.playerId !== 'string' ||
        !value.playerId
      )
        throw new Error('Ungültiger Spielername vom Server.');
      if (!('inventory' in value)) throw new Error('Ungültige Inventardaten vom Server.');
      return {
        ...character,
        playerId: value.playerId,
        playerName: value.playerName,
        inventory: parseInventoryItems(value.inventory),
      };
    });
  }

  async setLevel(code: string, playerId: string, level: number): Promise<void> {
    const { error } = await this.client.rpc('set_character_level', {
      room_code: code,
      target_player: playerId,
      target_level: level,
    });
    if (error) throw error;
  }
}

begin;

alter table public.game_characters
  add column hp_current integer check (hp_current between 0 and 100),
  add column hp_max integer check (hp_max between 1 and 100),
  add column strength integer check (strength between 0 and 100),
  add column dexterity integer check (dexterity between 0 and 100),
  add column constitution integer check (constitution between 0 and 100),
  add column intelligence integer check (intelligence between 0 and 100),
  add column wisdom integer check (wisdom between 0 and 100),
  add column charisma integer check (charisma between 0 and 100),
  add constraint character_hp_within_max check (
    hp_current is null or hp_max is null or hp_current <= hp_max
  );

create or replace function public.get_my_character(room_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id into target_room
  from public.game_rooms r
  join public.game_room_members m on m.room_id = r.id
  where r.code = room_code and m.user_id = auth.uid() and m.removed_at is null;
  if target_room is null then
    raise exception 'Room not found or access denied';
  end if;
  select jsonb_build_object(
    'name', c.name, 'species', c.species, 'characterClass', c.character_class,
    'hpCurrent', c.hp_current, 'hpMax', c.hp_max, 'strength', c.strength,
    'dexterity', c.dexterity, 'constitution', c.constitution,
    'intelligence', c.intelligence, 'wisdom', c.wisdom, 'charisma', c.charisma
  ) into result from public.game_characters c
  where c.room_id = target_room and c.user_id = auth.uid();
  return result;
end;
$$;

create or replace function public.get_dm_characters(room_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id into target_room from public.game_rooms r
  where r.code = room_code and r.dm_id = auth.uid();
  if target_room is null then
    raise exception 'Room not found or access denied';
  end if;
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'playerName', m.display_name, 'name', c.name,
      'species', c.species, 'characterClass', c.character_class,
      'hpCurrent', c.hp_current, 'hpMax', c.hp_max, 'strength', c.strength,
      'dexterity', c.dexterity, 'constitution', c.constitution,
      'intelligence', c.intelligence, 'wisdom', c.wisdom, 'charisma', c.charisma
    ) order by m.joined_at, m.user_id
  ), '[]'::jsonb) into result
  from public.game_characters c
  join public.game_room_members m on m.room_id = c.room_id and m.user_id = c.user_id
  where c.room_id = target_room and m.removed_at is null;
  return result;
end;
$$;

create function public.save_my_character_details(
  room_code text, character_name text, target_species text, target_class text,
  target_hp_current integer, target_hp_max integer, target_strength integer,
  target_dexterity integer, target_constitution integer, target_intelligence integer,
  target_wisdom integer, target_charisma integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.save_my_character(room_code, character_name, target_species, target_class);
  update public.game_characters c set
    hp_current = target_hp_current, hp_max = target_hp_max,
    strength = target_strength, dexterity = target_dexterity,
    constitution = target_constitution, intelligence = target_intelligence,
    wisdom = target_wisdom, charisma = target_charisma
  from public.game_rooms r
  where r.code = room_code and c.room_id = r.id and c.user_id = auth.uid();
  if not found then
    raise exception 'Character not found or access denied';
  end if;
end;
$$;

revoke all on function public.save_my_character_details(
  text, text, text, text, integer, integer, integer, integer, integer, integer, integer, integer
) from public, anon;
grant execute on function public.save_my_character_details(
  text, text, text, text, integer, integer, integer, integer, integer, integer, integer, integer
) to authenticated;

commit;

begin;

alter table public.game_characters
  add column level integer not null default 1 check (level between 1 and 20);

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
    'level', c.level,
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
      'playerId', c.user_id, 'playerName', m.display_name, 'name', c.name,
      'species', c.species, 'characterClass', c.character_class,
      'level', c.level,
      'hpCurrent', c.hp_current, 'hpMax', c.hp_max, 'strength', c.strength,
      'dexterity', c.dexterity, 'constitution', c.constitution,
      'intelligence', c.intelligence, 'wisdom', c.wisdom, 'charisma', c.charisma,
      'inventory', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', i.id, 'name', i.name, 'quantity', i.quantity, 'mushroomId', i.source_mushroom
        ) order by i.created_at, i.id)
        from public.game_inventory_items i where i.room_id = c.room_id and i.user_id = c.user_id
      ), '[]'::jsonb)
    ) order by m.joined_at, m.user_id
  ), '[]'::jsonb) into result
  from public.game_characters c
  join public.game_room_members m on m.room_id = c.room_id and m.user_id = c.user_id
  where c.room_id = target_room and m.removed_at is null;
  return result;
end;
$$;

create function public.set_character_level(
  room_code text, target_player uuid, target_level integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_level is null or target_level not between 1 and 20 then
    raise exception 'Invalid level';
  end if;
  update public.game_characters c set level = target_level
  from public.game_rooms r
  where r.code = room_code and r.dm_id = auth.uid()
    and c.room_id = r.id and c.user_id = target_player;
  if not found then
    raise exception 'Character not found or access denied';
  end if;
end;
$$;

revoke all on function public.set_character_level(text, uuid, integer) from public, anon;
grant execute on function public.set_character_level(text, uuid, integer) to authenticated;

commit;

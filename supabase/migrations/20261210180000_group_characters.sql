begin;

create table public.game_characters (
  room_id uuid not null,
  user_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 60 and name = btrim(name)),
  species text not null check (species in (
    'Mensch', 'Elf', 'Zwerg', 'Halbling', 'Ork', 'Gnom', 'Drachengeborener',
    'Tiefling', 'Halb-Elf', 'Halb-Ork', 'Aasimar', 'Kenku'
  )),
  character_class text not null check (character_class in (
    'Krieger', 'Magier', 'Waldläufer', 'Schurke', 'Kleriker', 'Barde',
    'Hexenmeister', 'Druide'
  )),
  primary key (room_id, user_id),
  foreign key (room_id, user_id) references public.game_room_members(room_id, user_id) on delete cascade
);

alter table public.game_characters enable row level security;
revoke all on public.game_characters from public, anon, authenticated;

create function public.get_my_character(room_code text)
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
  select jsonb_build_object('name', c.name, 'species', c.species, 'characterClass', c.character_class)
  into result from public.game_characters c
  where c.room_id = target_room and c.user_id = auth.uid();
  return result;
end;
$$;

create function public.save_my_character(
  room_code text, character_name text, target_species text, target_class text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id into target_room
  from public.game_rooms r
  join public.game_room_members m on m.room_id = r.id
  where r.code = room_code and m.user_id = auth.uid() and m.removed_at is null
  for update of m;
  if target_room is null then
    raise exception 'Room not found or access denied';
  end if;
  insert into public.game_characters (room_id, user_id, name, species, character_class)
  values (target_room, auth.uid(), btrim(character_name), target_species, target_class)
  on conflict (room_id, user_id) do update
  set name = excluded.name, species = excluded.species, character_class = excluded.character_class;
end;
$$;

create function public.get_dm_characters(room_code text)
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
      'species', c.species, 'characterClass', c.character_class
    ) order by m.joined_at, m.user_id
  ), '[]'::jsonb) into result
  from public.game_characters c
  join public.game_room_members m on m.room_id = c.room_id and m.user_id = c.user_id
  where c.room_id = target_room and m.removed_at is null;
  return result;
end;
$$;

revoke all on function public.get_my_character(text) from public, anon;
revoke all on function public.save_my_character(text, text, text, text) from public, anon;
revoke all on function public.get_dm_characters(text) from public, anon;
grant execute on function public.get_my_character(text) to authenticated;
grant execute on function public.save_my_character(text, text, text, text) to authenticated;
grant execute on function public.get_dm_characters(text) to authenticated;

commit;

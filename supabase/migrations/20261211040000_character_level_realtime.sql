begin;

alter table public.game_worlds
  add column characters_version uuid not null default gen_random_uuid();

create or replace function public.set_character_level(
  room_code text, target_player uuid, target_level integer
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
  if target_level is null or target_level not between 1 and 20 then
    raise exception 'Invalid level';
  end if;
  select r.id into target_room from public.game_rooms r
  where r.code = room_code and r.dm_id = auth.uid();
  if target_room is null then
    raise exception 'Character not found or access denied';
  end if;
  update public.game_characters set level = target_level
  where room_id = target_room and user_id = target_player;
  if not found then
    raise exception 'Character not found or access denied';
  end if;
  update public.game_worlds set characters_version = gen_random_uuid()
  where room_id = target_room;
end;
$$;

commit;

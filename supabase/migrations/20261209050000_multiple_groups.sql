begin;

alter table public.game_rooms add column name text;
update public.game_rooms set name = 'Spielraum ' || code;
alter table public.game_rooms alter column name set not null;
alter table public.game_rooms alter column name set default 'Spielraum';
alter table public.game_rooms add constraint game_room_name_valid
  check (char_length(btrim(name)) between 1 and 60);

create function public.create_named_game_room(group_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_room jsonb;
  clean_name text := btrim(group_name);
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if clean_name is null or char_length(clean_name) < 1 or char_length(clean_name) > 60 then
    raise exception 'Invalid group name';
  end if;
  created_room := public.create_game_room();
  update public.game_rooms set name = clean_name
  where code = created_room ->> 'code' and dm_id = auth.uid();
  if not found then
    raise exception 'Room creation failed';
  end if;
  return created_room || jsonb_build_object('name', clean_name);
end;
$$;

create function public.list_my_game_rooms(requested_role text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if requested_role = 'dm' then
    select coalesce(jsonb_agg(
      jsonb_build_object('code', code, 'role', 'dm', 'name', name)
      order by created_at desc, id
    ), '[]'::jsonb) into result
    from public.game_rooms where dm_id = auth.uid();
  elsif requested_role = 'player' then
    select coalesce(jsonb_agg(
      jsonb_build_object('code', r.code, 'role', 'player', 'name', r.name, 'displayName', m.display_name)
      order by m.joined_at desc, r.id
    ), '[]'::jsonb) into result
    from public.game_room_members m
    join public.game_rooms r on r.id = m.room_id
    where m.user_id = auth.uid() and m.removed_at is null;
  else
    raise exception 'Invalid role';
  end if;
  return result;
end;
$$;

create or replace function public.join_game_room(room_code text, player_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_room public.game_rooms%rowtype;
  clean_name text := btrim(player_name);
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if clean_name is null or char_length(clean_name) < 1 or char_length(clean_name) > 40 then
    raise exception 'Invalid display name';
  end if;
  if room_code is null or upper(btrim(room_code)) !~ '^[0-9A-F]{10}$' then
    raise exception 'Invalid room code';
  end if;
  select * into found_room from public.game_rooms where code = upper(btrim(room_code));
  if not found then
    raise exception 'Room not found';
  end if;
  if found_room.dm_id = auth.uid() then
    raise exception 'The DM cannot join their own room as a player';
  end if;
  insert into public.game_room_members (room_id, user_id, display_name)
  values (found_room.id, auth.uid(), clean_name)
  on conflict (room_id, user_id)
  do update set display_name = excluded.display_name, joined_at = now(), removed_at = null;
  return jsonb_build_object('code', found_room.code, 'role', 'player',
    'name', found_room.name, 'displayName', clean_name);
end;
$$;

revoke all on function public.create_named_game_room(text) from public, anon;
revoke all on function public.list_my_game_rooms(text) from public, anon;
grant execute on function public.create_named_game_room(text) to authenticated;
grant execute on function public.list_my_game_rooms(text) to authenticated;

commit;

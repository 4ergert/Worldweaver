create table public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  dm_id uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.game_room_members (
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  display_name text not null,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

alter table public.game_rooms enable row level security;
alter table public.game_room_members enable row level security;
revoke all on public.game_rooms, public.game_room_members from anon, authenticated;

create function public.create_game_room()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_code text;
  attempts integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  loop
    attempts := attempts + 1;
    new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    begin
      insert into public.game_rooms (code, dm_id) values (new_code, auth.uid());
      exit;
    exception when unique_violation then
      if attempts >= 5 then
        raise exception 'Could not generate room code';
      end if;
    end;
  end loop;

  return jsonb_build_object('code', new_code, 'role', 'dm');
end;
$$;

create function public.join_game_room(room_code text, player_name text)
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
  do update set display_name = excluded.display_name, joined_at = now();

  return jsonb_build_object('code', found_room.code, 'role', 'player', 'displayName', clean_name);
end;
$$;

create function public.get_my_game_room(requested_role text)
returns jsonb
language plpgsql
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
    select jsonb_build_object('code', code, 'role', 'dm') into result
    from public.game_rooms where dm_id = auth.uid() order by created_at desc limit 1;
  elsif requested_role = 'player' then
    select jsonb_build_object('code', r.code, 'role', 'player', 'displayName', m.display_name) into result
    from public.game_room_members m
    join public.game_rooms r on r.id = m.room_id
    where m.user_id = auth.uid() order by m.joined_at desc limit 1;
  else
    raise exception 'Invalid role';
  end if;
  return result;
end;
$$;

revoke all on function public.create_game_room() from public, anon;
revoke all on function public.join_game_room(text, text) from public, anon;
revoke all on function public.get_my_game_room(text) from public, anon;
grant execute on function public.create_game_room() to authenticated;
grant execute on function public.join_game_room(text, text) to authenticated;
grant execute on function public.get_my_game_room(text) to authenticated;

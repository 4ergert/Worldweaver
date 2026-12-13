begin;

-- Tisch-Tablet: Der DM erzeugt einen 24 Stunden gültigen Kopplungs-Token (QR-Code).
-- Das Tablet meldet sich anonym an, löst den Token ein und bekommt Lese- und Spielfeldrechte.
alter table public.game_worlds
  add column table_version uuid not null default gen_random_uuid(),
  add column table_moves boolean not null default true,
  add column table_hint text check (table_hint is null or char_length(table_hint) between 1 and 300);

create table public.game_table_tokens (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create table public.game_table_sessions (
  user_id uuid primary key,
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  token_id uuid not null references public.game_table_tokens(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index game_table_sessions_room on public.game_table_sessions (room_id);

alter table public.game_table_tokens enable row level security;
alter table public.game_table_sessions enable row level security;
revoke all on public.game_table_tokens from public, anon, authenticated;
revoke all on public.game_table_sessions from public, anon, authenticated;

create function public.is_table_session(target_room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.game_table_sessions s
    where s.user_id = (select auth.uid()) and s.room_id = target_room and s.expires_at > now()
  );
$$;

revoke all on function public.is_table_session(uuid) from public, anon;
grant execute on function public.is_table_session(uuid) to authenticated;

create or replace function public.can_read_game_world(target_room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.game_rooms r
    where r.id = target_room and (
      r.dm_id = (select auth.uid())
      or exists (
        select 1 from public.game_room_members m
        where m.room_id = r.id and m.user_id = (select auth.uid())
          and m.removed_at is null
      )
      or public.is_table_session(r.id)
    )
  );
$$;

create function public.create_table_token(room_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  new_token text;
  valid_until timestamptz := now() + interval '24 hours';
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id into target_room from public.game_rooms r
  where r.code = room_code and r.dm_id = auth.uid();
  if target_room is null then
    raise exception 'World not found or access denied';
  end if;
  delete from public.game_table_tokens t
  where t.room_id = target_room and (t.expires_at <= now() or t.revoked_at is not null);
  new_token := pg_catalog.replace(
    gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.game_table_tokens (room_id, token_hash, expires_at)
  values (
    target_room,
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(new_token, 'UTF8')), 'hex'),
    valid_until
  );
  return jsonb_build_object('token', new_token, 'expiresAt', valid_until);
end;
$$;

create function public.claim_table_session(table_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  token_row public.game_table_tokens%rowtype;
  room public.game_rooms%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if table_token is null or table_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid table token';
  end if;
  select * into token_row from public.game_table_tokens t
  where t.token_hash = pg_catalog.encode(
      pg_catalog.sha256(pg_catalog.convert_to(table_token, 'UTF8')), 'hex')
    and t.revoked_at is null and t.expires_at > now();
  if not found then
    raise exception 'Invalid table token';
  end if;
  select * into room from public.game_rooms r where r.id = token_row.room_id;
  if room.dm_id = auth.uid() or exists (
    select 1 from public.game_room_members m
    where m.room_id = room.id and m.user_id = auth.uid() and m.removed_at is null
  ) then
    raise exception 'Table needs its own device login';
  end if;
  insert into public.game_table_sessions (user_id, room_id, token_id, expires_at)
  values (auth.uid(), room.id, token_row.id, token_row.expires_at)
  on conflict (user_id) do update
  set room_id = excluded.room_id, token_id = excluded.token_id,
      expires_at = excluded.expires_at, created_at = now();
  update public.game_worlds set table_version = gen_random_uuid() where room_id = room.id;
  return jsonb_build_object('roomId', room.id, 'roomCode', room.code,
    'expiresAt', token_row.expires_at);
end;
$$;

create function public.get_my_table_session()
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
  select jsonb_build_object('roomId', r.id, 'roomCode', r.code, 'expiresAt', s.expires_at)
  into result
  from public.game_table_sessions s
  join public.game_rooms r on r.id = s.room_id
  where s.user_id = auth.uid() and s.expires_at > now();
  return result;
end;
$$;

create function public.leave_table_session()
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
  delete from public.game_table_sessions s where s.user_id = auth.uid()
  returning s.room_id into target_room;
  if target_room is not null then
    update public.game_worlds set table_version = gen_random_uuid() where room_id = target_room;
  end if;
end;
$$;

create function public.revoke_table_sessions(room_code text)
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
  select r.id into target_room from public.game_rooms r
  where r.code = room_code and r.dm_id = auth.uid();
  if target_room is null then
    raise exception 'World not found or access denied';
  end if;
  update public.game_table_tokens t set revoked_at = now()
  where t.room_id = target_room and t.revoked_at is null;
  delete from public.game_table_sessions s where s.room_id = target_room;
  update public.game_worlds set table_version = gen_random_uuid() where room_id = target_room;
end;
$$;

create function public.get_table_state(room_code text)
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
  select jsonb_build_object(
    'version', w.table_version,
    'moves', w.table_moves,
    'hint', w.table_hint,
    'tables', case when r.dm_id = auth.uid() then (
      select count(*) from public.game_table_sessions s
      where s.room_id = r.id and s.expires_at > now()
    ) else null end
  ) into result
  from public.game_worlds w
  join public.game_rooms r on r.id = w.room_id
  where r.code = room_code and public.can_read_game_world(r.id);
  if result is null then
    raise exception 'World not found or access denied';
  end if;
  return result;
end;
$$;

create function public.set_table_options(room_code text, allow_moves boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if allow_moves is null then
    raise exception 'Invalid table options';
  end if;
  update public.game_worlds w
  set table_moves = allow_moves, table_version = gen_random_uuid()
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code and r.dm_id = auth.uid();
  if not found then
    raise exception 'World not found or access denied';
  end if;
end;
$$;

create function public.set_table_hint(room_code text, hint_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_hint text := nullif(pg_catalog.btrim(coalesce(hint_text, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if clean_hint is not null and char_length(clean_hint) > 300 then
    raise exception 'Invalid table hint';
  end if;
  update public.game_worlds w
  set table_hint = clean_hint, table_version = gen_random_uuid()
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code and r.dm_id = auth.uid();
  if not found then
    raise exception 'World not found or access denied';
  end if;
end;
$$;

-- Figuren dürfen vom Tisch bewegt werden, solange der DM das nicht abgeschaltet hat.
create or replace function public.move_game_map_token(
  room_code text, target_user uuid, target_map text, target_x double precision, target_y double precision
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
  if target_map is null or target_map not in ('tavern', 'hut', 'forest_edge', 'forest_encounter',
      'forest_fork', 'owl_bridge', 'glow_mushrooms')
    or target_x is null or target_y is null
    or not (target_x between 5 and 95 and target_y between 5 and 95) then
    raise exception 'Invalid map position';
  end if;
  update public.game_map_tokens t
  set x = target_x, y = target_y
  from public.game_rooms r
  join public.game_worlds w on w.room_id = r.id
  where r.id = t.room_id and r.code = room_code
    and t.user_id = target_user and t.map_id = target_map and t.active
    and (r.dm_id = auth.uid()
      or (public.is_table_session(r.id) and w.table_moves)
      or (
        t.user_id = auth.uid() and exists (
          select 1 from public.game_room_members m
          where m.room_id = r.id and m.user_id = auth.uid() and m.removed_at is null
        )
      ));
  if not found then
    raise exception 'Token not found or access denied';
  end if;
end;
$$;

-- Der Tisch sammelt einen Pilz für die ausgewählte Spielfigur ein.
create function public.table_collect_glow_mushroom(
  room_code text, target_mushroom integer, target_player uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  world public.game_worlds%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_mushroom is null or target_mushroom not in (1, 2, 3) or target_player is null then
    raise exception 'Invalid mushroom state';
  end if;
  select r.id into target_room from public.game_rooms r
  where r.code = room_code and public.is_table_session(r.id);
  if target_room is null then
    raise exception 'Mushroom unavailable or access denied';
  end if;
  perform 1 from public.game_room_members m
  join public.game_characters c on c.room_id = m.room_id and c.user_id = m.user_id
  where m.room_id = target_room and m.user_id = target_player and m.removed_at is null
  for update of m;
  if not found then
    raise exception 'Active player character required';
  end if;
  select * into world from public.game_worlds w where w.room_id = target_room for update;
  if not world.table_moves or world.campaign_scene <> 'glow_mushrooms'
    or (target_mushroom = 3 and not world.third_glow_mushroom_visible) then
    raise exception 'Mushroom unavailable or access denied';
  end if;
  if target_mushroom = any(world.collected_glow_mushrooms) then
    raise exception 'Mushroom already collected';
  end if;
  insert into public.game_inventory_items (room_id, user_id, name, quantity, source_mushroom)
  values (target_room, target_player, 'Glühpilz', 1, target_mushroom);
  update public.game_worlds
  set collected_glow_mushrooms = array_append(collected_glow_mushrooms, target_mushroom),
      inventory_version = gen_random_uuid()
  where room_id = target_room;
end;
$$;

revoke all on function public.create_table_token(text) from public, anon;
revoke all on function public.claim_table_session(text) from public, anon;
revoke all on function public.get_my_table_session() from public, anon;
revoke all on function public.leave_table_session() from public, anon;
revoke all on function public.revoke_table_sessions(text) from public, anon;
revoke all on function public.get_table_state(text) from public, anon;
revoke all on function public.set_table_options(text, boolean) from public, anon;
revoke all on function public.set_table_hint(text, text) from public, anon;
revoke all on function public.table_collect_glow_mushroom(text, integer, uuid) from public, anon;
grant execute on function public.create_table_token(text) to authenticated;
grant execute on function public.claim_table_session(text) to authenticated;
grant execute on function public.get_my_table_session() to authenticated;
grant execute on function public.leave_table_session() to authenticated;
grant execute on function public.revoke_table_sessions(text) to authenticated;
grant execute on function public.get_table_state(text) to authenticated;
grant execute on function public.set_table_options(text, boolean) to authenticated;
grant execute on function public.set_table_hint(text, text) to authenticated;
grant execute on function public.table_collect_glow_mushroom(text, integer, uuid) to authenticated;

commit;

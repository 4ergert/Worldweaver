begin;

alter table public.game_room_members add column removed_at timestamptz;

create policy "Players can read their own memberships"
on public.game_room_members
for select to authenticated
using (user_id = auth.uid());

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

  return jsonb_build_object('code', found_room.code, 'role', 'player', 'displayName', clean_name);
end;
$$;

create or replace function public.get_my_game_room(requested_role text)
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
    where m.user_id = auth.uid() and m.removed_at is null
    order by m.joined_at desc limit 1;
  else
    raise exception 'Invalid role';
  end if;
  return result;
end;
$$;

create function public.remove_game_room_member(room_code text, member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  update public.game_room_members
  set removed_at = now(), display_name = ''
  where user_id = member_id
    and removed_at is null
    and room_id = (
      select id from public.game_rooms where code = room_code and dm_id = auth.uid()
    );
  if not found then
    raise exception 'Active participant not found or access denied';
  end if;
end;
$$;

create function public.is_active_game_room_member(room_code text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  return exists (
    select 1 from public.game_room_members m
    join public.game_rooms r on r.id = m.room_id
    where r.code = room_code and m.user_id = auth.uid() and m.removed_at is null
  );
end;
$$;

revoke all on function public.remove_game_room_member(text, uuid) from public, anon;
revoke all on function public.is_active_game_room_member(text) from public, anon;
grant execute on function public.remove_game_room_member(text, uuid) to authenticated;
grant execute on function public.is_active_game_room_member(text) to authenticated;

commit;

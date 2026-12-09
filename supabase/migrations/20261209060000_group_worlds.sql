begin;

create table public.game_worlds (
  room_id uuid primary key references public.game_rooms(id) on delete cascade,
  name text not null default 'Neue Welt'
    check (char_length(btrim(name)) between 1 and 100),
  description text not null default ''
    check (char_length(description) <= 3000),
  start_location text not null default 'Die kleine Taverne'
);

alter table public.game_worlds enable row level security;
revoke all on public.game_worlds from public, anon, authenticated;
grant select on public.game_worlds to authenticated;

create function public.can_read_game_world(target_room uuid)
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
    )
  );
$$;

revoke all on function public.can_read_game_world(uuid) from public, anon;
grant execute on function public.can_read_game_world(uuid) to authenticated;

create policy "Group members can read their world"
on public.game_worlds
for select to authenticated
using (public.can_read_game_world(room_id));

create function public.create_default_game_world()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_worlds (room_id, name) values (new.id, new.name);
  return new;
end;
$$;

revoke all on function public.create_default_game_world() from public, anon, authenticated;

create trigger create_default_game_world
after insert on public.game_rooms
for each row execute function public.create_default_game_world();

insert into public.game_worlds (room_id, name)
select id, name from public.game_rooms
on conflict (room_id) do nothing;

create function public.get_game_world(room_code text)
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
    'roomId', w.room_id, 'name', w.name, 'description', w.description,
    'startLocation', w.start_location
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

create function public.update_game_world(room_code text, world_name text, world_description text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
  clean_name text := btrim(world_name);
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if clean_name is null or char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'Invalid world name';
  end if;
  if world_description is null or char_length(world_description) > 3000 then
    raise exception 'Invalid world description';
  end if;
  update public.game_worlds w
  set name = clean_name, description = world_description
  where w.room_id = (
    select r.id from public.game_rooms r where r.code = room_code and r.dm_id = auth.uid()
  )
  returning jsonb_build_object(
    'roomId', w.room_id, 'name', w.name, 'description', w.description,
    'startLocation', w.start_location
  ) into result;
  if result is null then
    raise exception 'World not found or access denied';
  end if;
  return result;
end;
$$;

revoke all on function public.get_game_world(text) from public, anon;
revoke all on function public.update_game_world(text, text, text) from public, anon;
grant execute on function public.get_game_world(text) to authenticated;
grant execute on function public.update_game_world(text, text, text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'game_worlds'
  ) then
    alter publication supabase_realtime add table public.game_worlds;
  end if;
end;
$$;

commit;

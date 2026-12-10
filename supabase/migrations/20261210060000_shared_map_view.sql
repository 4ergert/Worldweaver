begin;

alter table public.game_worlds
  add column shared_map_view text not null default 'detail'
    check (shared_map_view in ('region', 'detail')),
  add column shared_map_view_version uuid not null default gen_random_uuid();

create or replace function public.get_game_world(room_code text)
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
    'startLocation', w.start_location, 'campaignScene', w.campaign_scene,
    'sharedMapView', w.shared_map_view, 'sharedMapViewVersion', w.shared_map_view_version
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

create or replace function public.update_game_world(room_code text, world_name text, world_description text)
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
    'startLocation', w.start_location, 'campaignScene', w.campaign_scene,
    'sharedMapView', w.shared_map_view, 'sharedMapViewVersion', w.shared_map_view_version
  ) into result;
  if result is null then
    raise exception 'World not found or access denied';
  end if;
  return result;
end;
$$;

create function public.set_shared_map_view(room_code text, target_view text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_view is null or target_view not in ('region', 'detail') then
    raise exception 'Invalid map view';
  end if;
  update public.game_worlds w
  set shared_map_view = target_view, shared_map_view_version = gen_random_uuid()
  where w.room_id = (
    select r.id from public.game_rooms r where r.code = room_code and r.dm_id = auth.uid()
  );
  if not found then
    raise exception 'World not found or access denied';
  end if;
end;
$$;

revoke all on function public.set_shared_map_view(text, text) from public, anon;
grant execute on function public.set_shared_map_view(text, text) to authenticated;

commit;

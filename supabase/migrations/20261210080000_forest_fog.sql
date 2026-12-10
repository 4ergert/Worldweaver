begin;

alter table public.game_worlds
  add column revealed_waypoints text[] not null default array['tavern']::text[]
  check (
    array_position(revealed_waypoints, null) is null
    and 'tavern' = any(revealed_waypoints)
    and revealed_waypoints <@ array['tavern', 'forest_edge', 'forest_encounter', 'forest_fork',
      'owl_bridge', 'baba_yaga_hut', 'glow_mushrooms']::text[]
  );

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
    'sharedMapView', w.shared_map_view, 'sharedMapViewVersion', w.shared_map_view_version,
    'revealedWaypoints', w.revealed_waypoints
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
    'sharedMapView', w.shared_map_view, 'sharedMapViewVersion', w.shared_map_view_version,
    'revealedWaypoints', w.revealed_waypoints
  ) into result;
  if result is null then
    raise exception 'World not found or access denied';
  end if;
  return result;
end;
$$;

create function public.reveal_forest_waypoint(room_code text, target_waypoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_waypoint is null or target_waypoint not in ('tavern', 'forest_edge', 'forest_encounter',
      'forest_fork', 'owl_bridge', 'baba_yaga_hut', 'glow_mushrooms') then
    raise exception 'Invalid forest waypoint';
  end if;
  update public.game_worlds w
  set revealed_waypoints = case
    when target_waypoint = any(w.revealed_waypoints) then w.revealed_waypoints
    else array_append(w.revealed_waypoints, target_waypoint)
  end
  where w.room_id = (
    select r.id from public.game_rooms r where r.code = room_code and r.dm_id = auth.uid()
  );
  if not found then
    raise exception 'World not found or access denied';
  end if;
end;
$$;

revoke all on function public.reveal_forest_waypoint(text, text) from public, anon;
grant execute on function public.reveal_forest_waypoint(text, text) to authenticated;

commit;

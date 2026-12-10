begin;

alter table public.game_worlds
  drop constraint game_worlds_revealed_waypoints_check;

alter table public.game_worlds
  add constraint game_worlds_revealed_waypoints_check
  check (
    array_position(revealed_waypoints, null) is null
    and revealed_waypoints <@ array['tavern', 'forest_edge', 'forest_encounter', 'forest_fork',
      'owl_bridge', 'baba_yaga_hut', 'glow_mushrooms']::text[]
  );

create function public.cover_forest_waypoint(room_code text, target_waypoint text)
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
  set revealed_waypoints = array_remove(w.revealed_waypoints, target_waypoint)
  where w.room_id = (
    select r.id from public.game_rooms r where r.code = room_code and r.dm_id = auth.uid()
  );
  if not found then
    raise exception 'World not found or access denied';
  end if;
end;
$$;

revoke all on function public.cover_forest_waypoint(text, text) from public, anon;
grant execute on function public.cover_forest_waypoint(text, text) to authenticated;

commit;

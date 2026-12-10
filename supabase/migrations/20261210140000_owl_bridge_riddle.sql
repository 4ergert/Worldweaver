begin;

alter table public.game_worlds
  add column owl_riddle_visible boolean not null default false,
  add column owl_hint_visible boolean not null default false,
  add column owl_bridge_open boolean not null default false;

create function public.get_owl_bridge(room_code text)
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
    'riddle', case when w.owl_riddle_visible then
      'Ich bin immer bei dir, doch du kannst mich nicht festhalten. Wenn du rennst, werde ich schneller. Wenn du zur Ruhe kommst, werde ich langsamer. Was bin ich?'
      else null end,
    'hint', case when w.owl_hint_visible then
      'Die Eule legt eine Klaue auf ihre Brust und hebt und senkt sie langsam.'
      else null end,
    'open', w.owl_bridge_open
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

create function public.set_owl_bridge_state(room_code text, target_field text, target_value boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_field is null or target_field not in ('riddle', 'hint', 'open')
    or target_value is null then
    raise exception 'Invalid owl bridge state';
  end if;
  update public.game_worlds w
  set owl_riddle_visible = case when target_field = 'riddle' then target_value else w.owl_riddle_visible end,
      owl_hint_visible = case when target_field = 'hint' then target_value else w.owl_hint_visible end,
      owl_bridge_open = case when target_field = 'open' then target_value else w.owl_bridge_open end
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code and r.dm_id = auth.uid();
  if not found then
    raise exception 'World not found or access denied';
  end if;
end;
$$;

revoke all on function public.get_owl_bridge(text) from public, anon;
revoke all on function public.set_owl_bridge_state(text, text, boolean) from public, anon;
grant execute on function public.get_owl_bridge(text) to authenticated;
grant execute on function public.set_owl_bridge_state(text, text, boolean) to authenticated;

commit;

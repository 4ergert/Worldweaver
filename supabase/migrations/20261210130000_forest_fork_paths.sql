begin;

alter table public.game_worlds
  add column selected_fork_path text
    check (selected_fork_path in ('wide', 'narrow', 'overgrown')),
  add column revealed_fork_hints text[] not null default array[]::text[]
    check (
      array_position(revealed_fork_hints, null) is null
      and revealed_fork_hints <@ array['wide', 'narrow', 'overgrown']::text[]
    );

create function public.get_forest_fork(room_code text)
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
    'selectedPath', w.selected_fork_path,
    'hints', (
      select coalesce(jsonb_agg(jsonb_build_object('path', hint.path, 'text', hint.text)), '[]'::jsonb)
      from (values
        ('wide', 'Schleifspuren führen zu einer verlassenen Köhlerhütte mit trockenem Holz und einer zweiten Laterne.'),
        ('narrow', 'Zerbrochene Zweige führen zu einem in Ranken gefangenen Reh. Befreit läuft es ein Stück voraus und wartet.'),
        ('overgrown', 'An einem Ast hängt ein roter Wollfaden, passend zu Lenis Schal.')
      ) as hint(path, text)
      where hint.path = any(w.revealed_fork_hints)
    )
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

create function public.select_forest_fork_path(room_code text, target_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_path is null or target_path not in ('wide', 'narrow', 'overgrown') then
    raise exception 'Invalid forest path';
  end if;
  update public.game_worlds w
  set selected_fork_path = target_path
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code
    and public.can_read_game_world(r.id) and w.campaign_scene = 'forest_fork';
  if not found then
    raise exception 'Forest fork not active or access denied';
  end if;
end;
$$;

create function public.set_forest_fork_hint(room_code text, target_path text, target_visible boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_path is null or target_path not in ('wide', 'narrow', 'overgrown')
    or target_visible is null then
    raise exception 'Invalid forest hint';
  end if;
  update public.game_worlds w
  set revealed_fork_hints = case
    when target_visible and not (target_path = any(w.revealed_fork_hints))
      then array_append(w.revealed_fork_hints, target_path)
    when not target_visible then array_remove(w.revealed_fork_hints, target_path)
    else w.revealed_fork_hints
  end
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code and r.dm_id = auth.uid();
  if not found then
    raise exception 'World not found or access denied';
  end if;
end;
$$;

revoke all on function public.get_forest_fork(text) from public, anon;
revoke all on function public.select_forest_fork_path(text, text) from public, anon;
revoke all on function public.set_forest_fork_hint(text, text, boolean) from public, anon;
grant execute on function public.get_forest_fork(text) to authenticated;
grant execute on function public.select_forest_fork_path(text, text) to authenticated;
grant execute on function public.set_forest_fork_hint(text, text, boolean) to authenticated;

commit;

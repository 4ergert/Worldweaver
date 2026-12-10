begin;

alter table public.game_worlds
  add column collected_glow_mushrooms integer[] not null default array[]::integer[]
    check (
      array_position(collected_glow_mushrooms, null) is null
      and collected_glow_mushrooms <@ array[1, 2, 3]::integer[]
    ),
  add column third_glow_mushroom_visible boolean not null default false;

create function public.create_default_glow_mushroom_npcs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, visible, x, y)
  values (new.room_id, 'glow_mushrooms', 'large_shadow', 'Großes Schattenwesen', true, 57, 25);
  return new;
end;
$$;

revoke all on function public.create_default_glow_mushroom_npcs() from public, anon, authenticated;

create trigger create_default_glow_mushroom_npcs
after insert on public.game_worlds
for each row execute function public.create_default_glow_mushroom_npcs();

insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, visible, x, y)
select w.room_id, 'glow_mushrooms', 'large_shadow', 'Großes Schattenwesen', true, 57, 25
from public.game_worlds w
on conflict (room_id, map_id, npc_key) do nothing;

create function public.get_glow_mushrooms(room_code text, include_hidden boolean)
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
  if include_hidden is null then
    raise exception 'Invalid mushroom visibility';
  end if;
  select jsonb_agg(jsonb_build_object(
    'id', mushroom.id,
    'visible', mushroom.id <> 3 or w.third_glow_mushroom_visible,
    'collected', mushroom.id = any(w.collected_glow_mushrooms)
  ) order by mushroom.id) into result
  from public.game_worlds w
  join public.game_rooms r on r.id = w.room_id
  cross join (values (1), (2), (3)) as mushroom(id)
  where r.code = room_code
    and public.can_read_game_world(r.id)
    and (not include_hidden or r.dm_id = auth.uid())
    and (mushroom.id <> 3 or w.third_glow_mushroom_visible or include_hidden);
  if result is null then
    raise exception 'World not found or access denied';
  end if;
  return result;
end;
$$;

create function public.set_glow_mushroom_collected(
  room_code text, target_mushroom integer, target_collected boolean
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
  if target_mushroom is null or target_mushroom not in (1, 2, 3)
    or target_collected is null then
    raise exception 'Invalid mushroom state';
  end if;
  update public.game_worlds w
  set collected_glow_mushrooms = case
    when target_collected and not (target_mushroom = any(w.collected_glow_mushrooms))
      then array_append(w.collected_glow_mushrooms, target_mushroom)
    when not target_collected then array_remove(w.collected_glow_mushrooms, target_mushroom)
    else w.collected_glow_mushrooms
  end
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code
    and (
      (target_collected and public.can_read_game_world(r.id)
        and w.campaign_scene = 'glow_mushrooms'
        and (target_mushroom <> 3 or w.third_glow_mushroom_visible))
      or (not target_collected and r.dm_id = auth.uid())
    );
  if not found then
    raise exception 'Mushroom unavailable or access denied';
  end if;
end;
$$;

create function public.set_third_glow_mushroom_visible(room_code text, target_visible boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_visible is null then
    raise exception 'Invalid mushroom visibility';
  end if;
  update public.game_worlds w
  set third_glow_mushroom_visible = target_visible
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code and r.dm_id = auth.uid();
  if not found then
    raise exception 'World not found or access denied';
  end if;
end;
$$;

revoke all on function public.get_glow_mushrooms(text, boolean) from public, anon;
revoke all on function public.set_glow_mushroom_collected(text, integer, boolean) from public, anon;
revoke all on function public.set_third_glow_mushroom_visible(text, boolean) from public, anon;
grant execute on function public.get_glow_mushrooms(text, boolean) to authenticated;
grant execute on function public.set_glow_mushroom_collected(text, integer, boolean) to authenticated;
grant execute on function public.set_third_glow_mushroom_visible(text, boolean) to authenticated;

commit;

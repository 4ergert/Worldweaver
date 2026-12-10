begin;

alter table public.game_worlds
  add column npc_tokens_version uuid not null default gen_random_uuid();

create table public.game_npc_tokens (
  room_id uuid not null references public.game_worlds(room_id) on delete cascade,
  map_id text not null check (map_id in ('tavern', 'hut', 'forest_edge', 'forest_encounter',
    'forest_fork', 'owl_bridge', 'glow_mushrooms')),
  npc_key text not null check (char_length(npc_key) between 1 and 80),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  visible boolean not null default true,
  x double precision not null check (x between 5 and 95),
  y double precision not null check (y between 5 and 95),
  primary key (room_id, map_id, npc_key)
);

alter table public.game_npc_tokens enable row level security;
revoke all on public.game_npc_tokens from public, anon, authenticated;
grant select on public.game_npc_tokens to authenticated;

create policy "Group members can read visible NPCs"
on public.game_npc_tokens for select to authenticated
using (
  public.can_read_game_world(room_id)
  and (visible or public.is_game_room_dm(room_id))
);

create function public.notify_game_npc_tokens_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.game_worlds set npc_tokens_version = gen_random_uuid()
  where room_id = new.room_id;
  return new;
end;
$$;

revoke all on function public.notify_game_npc_tokens_changed() from public, anon, authenticated;

create trigger notify_game_npc_tokens_changed
after insert or update on public.game_npc_tokens
for each row execute function public.notify_game_npc_tokens_changed();

create function public.create_default_tavern_npcs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, x, y)
  values (new.room_id, 'tavern', 'mara', 'Mara', 76, 51),
         (new.room_id, 'tavern', 'forester', 'Förster', 61, 36);
  return new;
end;
$$;

revoke all on function public.create_default_tavern_npcs() from public, anon, authenticated;

create trigger create_default_tavern_npcs
after insert on public.game_worlds
for each row execute function public.create_default_tavern_npcs();

insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, x, y)
select w.room_id, 'tavern', npc.npc_key, npc.display_name, npc.x, npc.y
from public.game_worlds w
cross join (values ('mara', 'Mara', 76, 51), ('forester', 'Förster', 61, 36))
  as npc(npc_key, display_name, x, y)
on conflict (room_id, map_id, npc_key) do nothing;

create function public.move_game_npc_token(
  room_code text, target_map text, target_npc text, target_x double precision, target_y double precision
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
  if target_map is null or target_npc is null or target_x is null or target_y is null
    or not (target_x between 5 and 95 and target_y between 5 and 95) then
    raise exception 'Invalid NPC position';
  end if;
  update public.game_npc_tokens t
  set x = target_x, y = target_y
  from public.game_rooms r
  where r.id = t.room_id and r.code = room_code and r.dm_id = auth.uid()
    and t.map_id = target_map and t.npc_key = target_npc and t.visible;
  if not found then
    raise exception 'NPC not found or access denied';
  end if;
end;
$$;

create function public.set_game_npc_visibility(
  room_code text, target_map text, target_npc text, target_visible boolean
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
  if target_map is null or target_npc is null or target_visible is null then
    raise exception 'Invalid NPC visibility';
  end if;
  update public.game_npc_tokens t
  set visible = target_visible
  from public.game_rooms r
  where r.id = t.room_id and r.code = room_code and r.dm_id = auth.uid()
    and t.map_id = target_map and t.npc_key = target_npc;
  if not found then
    raise exception 'NPC not found or access denied';
  end if;
end;
$$;

revoke all on function public.move_game_npc_token(text, text, text, double precision, double precision) from public, anon;
revoke all on function public.set_game_npc_visibility(text, text, text, boolean) from public, anon;
grant execute on function public.move_game_npc_token(text, text, text, double precision, double precision) to authenticated;
grant execute on function public.set_game_npc_visibility(text, text, text, boolean) to authenticated;

commit;

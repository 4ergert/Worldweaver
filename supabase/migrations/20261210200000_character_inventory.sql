begin;

alter table public.game_worlds
  add column inventory_version uuid not null default gen_random_uuid();

create table public.game_inventory_items (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  user_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80 and name = btrim(name)),
  quantity integer not null check (quantity between 1 and 9999),
  source_mushroom integer check (source_mushroom in (1, 2, 3)),
  created_at timestamptz not null default now(),
  foreign key (room_id, user_id) references public.game_characters(room_id, user_id) on delete cascade,
  check (source_mushroom is null or (name = 'Glühpilz' and quantity = 1))
);

create unique index game_inventory_mushroom_unique
  on public.game_inventory_items (room_id, source_mushroom)
  where source_mushroom is not null;

alter table public.game_inventory_items enable row level security;
revoke all on public.game_inventory_items from public, anon, authenticated;

create function public.lock_inventory_owner(room_code text)
returns uuid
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
  select r.id into target_room
  from public.game_rooms r
  join public.game_room_members m on m.room_id = r.id
  where r.code = room_code and m.user_id = auth.uid() and m.removed_at is null
  for update of m;
  if target_room is null or not exists (
    select 1 from public.game_characters c
    where c.room_id = target_room and c.user_id = auth.uid()
  ) then
    raise exception 'Active player character required';
  end if;
  perform 1 from public.game_worlds w where w.room_id = target_room for update;
  if not found then
    raise exception 'World not found';
  end if;
  return target_room;
end;
$$;
revoke all on function public.lock_inventory_owner(text) from public, anon, authenticated;

create function public.get_my_inventory(room_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id into target_room
  from public.game_rooms r
  join public.game_room_members m on m.room_id = r.id
  join public.game_characters c on c.room_id = m.room_id and c.user_id = m.user_id
  where r.code = room_code and m.user_id = auth.uid() and m.removed_at is null;
  if target_room is null then
    raise exception 'Active player character required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'name', i.name, 'quantity', i.quantity, 'mushroomId', i.source_mushroom
  ) order by i.created_at, i.id), '[]'::jsonb) into result
  from public.game_inventory_items i
  where i.room_id = target_room and i.user_id = auth.uid();
  return jsonb_build_object('roomId', target_room, 'items', result);
end;
$$;

create function public.save_inventory_item(
  room_code text, item_id uuid, item_name text, item_quantity integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid;
begin
  if item_name is null or char_length(btrim(item_name)) not between 1 and 80
    or item_quantity is null or item_quantity not between 1 and 9999 then
    raise exception 'Invalid inventory item';
  end if;
  target_room := public.lock_inventory_owner(room_code);
  if item_id is null then
    insert into public.game_inventory_items (room_id, user_id, name, quantity)
    values (target_room, auth.uid(), btrim(item_name), item_quantity);
  else
    update public.game_inventory_items i
    set name = btrim(item_name), quantity = item_quantity
    where i.id = item_id and i.room_id = target_room and i.user_id = auth.uid()
      and i.source_mushroom is null;
    if not found then
      raise exception 'Item not found or cannot be edited';
    end if;
  end if;
  update public.game_worlds set inventory_version = gen_random_uuid() where room_id = target_room;
end;
$$;

create function public.delete_inventory_item(room_code text, item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid;
begin
  target_room := public.lock_inventory_owner(room_code);
  delete from public.game_inventory_items i
  where i.id = item_id and i.room_id = target_room and i.user_id = auth.uid();
  if not found then
    raise exception 'Item not found or access denied';
  end if;
  update public.game_worlds set inventory_version = gen_random_uuid() where room_id = target_room;
end;
$$;

create or replace function public.set_glow_mushroom_collected(
  room_code text, target_mushroom integer, target_collected boolean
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
  if target_mushroom is null or target_mushroom not in (1, 2, 3)
    or target_collected is null then
    raise exception 'Invalid mushroom state';
  end if;
  if target_collected then
    target_room := public.lock_inventory_owner(room_code);
    select * into world from public.game_worlds where room_id = target_room;
    if world.campaign_scene <> 'glow_mushrooms'
      or (target_mushroom = 3 and not world.third_glow_mushroom_visible) then
      raise exception 'Mushroom unavailable or access denied';
    end if;
    if target_mushroom = any(world.collected_glow_mushrooms) then
      raise exception 'Mushroom already collected';
    end if;
    insert into public.game_inventory_items (room_id, user_id, name, quantity, source_mushroom)
    values (target_room, auth.uid(), 'Glühpilz', 1, target_mushroom);
    update public.game_worlds
    set collected_glow_mushrooms = array_append(collected_glow_mushrooms, target_mushroom),
        inventory_version = gen_random_uuid()
    where room_id = target_room;
  else
    select w.room_id into target_room from public.game_worlds w
    join public.game_rooms r on r.id = w.room_id
    where r.code = room_code and r.dm_id = auth.uid()
    for update of w;
    if target_room is null then
      raise exception 'Mushroom unavailable or access denied';
    end if;
    delete from public.game_inventory_items i
    where i.room_id = target_room and i.source_mushroom = target_mushroom;
    update public.game_worlds
    set collected_glow_mushrooms = array_remove(collected_glow_mushrooms, target_mushroom),
        inventory_version = gen_random_uuid()
    where room_id = target_room;
  end if;
end;
$$;

create or replace function public.get_dm_characters(room_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id into target_room from public.game_rooms r
  where r.code = room_code and r.dm_id = auth.uid();
  if target_room is null then
    raise exception 'Room not found or access denied';
  end if;
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'playerName', m.display_name, 'name', c.name,
      'species', c.species, 'characterClass', c.character_class,
      'hpCurrent', c.hp_current, 'hpMax', c.hp_max, 'strength', c.strength,
      'dexterity', c.dexterity, 'constitution', c.constitution,
      'intelligence', c.intelligence, 'wisdom', c.wisdom, 'charisma', c.charisma,
      'inventory', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', i.id, 'name', i.name, 'quantity', i.quantity, 'mushroomId', i.source_mushroom
        ) order by i.created_at, i.id)
        from public.game_inventory_items i where i.room_id = c.room_id and i.user_id = c.user_id
      ), '[]'::jsonb)
    ) order by m.joined_at, m.user_id
  ), '[]'::jsonb) into result
  from public.game_characters c
  join public.game_room_members m on m.room_id = c.room_id and m.user_id = c.user_id
  where c.room_id = target_room and m.removed_at is null;
  return result;
end;
$$;

update public.game_worlds
set collected_glow_mushrooms = array[]::integer[]
where cardinality(collected_glow_mushrooms) > 0;

revoke all on function public.get_my_inventory(text) from public, anon;
revoke all on function public.save_inventory_item(text, uuid, text, integer) from public, anon;
revoke all on function public.delete_inventory_item(text, uuid) from public, anon;
grant execute on function public.get_my_inventory(text) to authenticated;
grant execute on function public.save_inventory_item(text, uuid, text, integer) to authenticated;
grant execute on function public.delete_inventory_item(text, uuid) to authenticated;

commit;

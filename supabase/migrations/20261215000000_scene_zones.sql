begin;

-- Szenenzonen: unsichtbare Rechtecke auf der Szenenkarte, die der DM zieht. Tippt eine Spielfigur
-- (oder der Tisch für eine gewählte Figur) in eine Zone, prüft der Server Nähe, Gegenstand und Flags
-- und löst dann eine Aktion aus (Flag setzen, Einblendung für die ganze Gruppe).
-- Die Zonen werden nie an Spieler oder Tisch geschickt, sie sollen erraten werden.
alter table public.game_inventory_items
  add column item_key text check (item_key is null or item_key ~ '^[a-z0-9_]{1,40}$');

alter table public.game_npc_gifts
  add column item_key text check (item_key is null or item_key ~ '^[a-z0-9_]{1,40}$');

update public.game_inventory_items set item_key = 'lantern'
where item_key is null and name = 'Laterne';
update public.game_npc_gifts set item_key = 'lantern'
where item_key is null and item_name = 'Laterne';

create table public.game_world_flags (
  room_id uuid not null references public.game_worlds(room_id) on delete cascade,
  flag text not null check (flag ~ '^[a-z0-9_]{1,40}$'),
  set_at timestamptz not null default now(),
  primary key (room_id, flag)
);

create table public.game_scene_zones (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.game_worlds(room_id) on delete cascade,
  map_id text not null check (map_id in ('tavern', 'hut', 'forest_edge', 'forest_encounter',
    'forest_fork', 'owl_bridge', 'glow_mushrooms')),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  x double precision not null check (x between 0 and 100),
  y double precision not null check (y between 0 and 100),
  w double precision not null check (w between 1 and 100),
  h double precision not null check (h between 1 and 100),
  -- größter erlaubter Abstand der Figur zur Zone, in Prozent der Kartenbreite
  radius double precision not null default 12 check (radius between 0 and 100),
  active boolean not null default true,
  requires_item text check (requires_item is null or char_length(requires_item) between 1 and 80),
  requires_flag text check (requires_flag is null or requires_flag ~ '^[a-z0-9_]{1,40}$'),
  sets_flag text check (sets_flag is null or sets_flag ~ '^[a-z0-9_]{1,40}$'),
  success_text text not null check (char_length(btrim(success_text)) between 1 and 400),
  missing_text text check (missing_text is null or char_length(missing_text) between 1 and 400),
  far_text text check (far_text is null or char_length(far_text) between 1 and 400),
  done_text text check (done_text is null or char_length(done_text) between 1 and 400),
  created_at timestamptz not null default now(),
  check (x + w <= 100.001 and y + h <= 100.001)
);

create index game_scene_zones_room_map on public.game_scene_zones (room_id, map_id);

alter table public.game_world_flags enable row level security;
alter table public.game_scene_zones enable row level security;
revoke all on public.game_world_flags from public, anon, authenticated;
revoke all on public.game_scene_zones from public, anon, authenticated;

-- Welche Szenenkarte gehört zur aktuellen Kampagnenszene
create function public.scene_map(scene text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case scene
    when 'campaign_ending' then 'tavern'
    when 'baba_yaga_hut' then 'hut'
    else scene
  end;
$$;

revoke all on function public.scene_map(text) from public, anon, authenticated;

-- Standardzone: der Kamin der Taverne, in dem die Laterne entzündet wird
create function public.seed_default_scene_zones(target_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.game_scene_zones z where z.room_id = target_room) then
    insert into public.game_scene_zones (
      room_id, map_id, name, x, y, w, h, radius, requires_item, sets_flag,
      success_text, missing_text, far_text, done_text
    ) values (
      target_room, 'tavern', 'Kamin', 64, 21, 9, 12, 12, 'lantern', 'lantern_lit',
      'Die Laterne brennt jetzt. Ihr könnt euch auf die Suche machen.',
      'Das Feuer knistert, aber ohne Licht bringt das nichts.',
      'Von hier erreichst du den Kamin nicht.',
      'Die Laterne brennt bereits.'
    );
  end if;
  update public.game_npc_gifts g set item_key = 'lantern'
  where g.room_id = target_room and g.npc_key = 'forester'
    and g.item_name = 'Laterne' and g.item_key is null;
end;
$$;

revoke all on function public.seed_default_scene_zones(uuid) from public, anon, authenticated;

create function public.create_default_scene_zones()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_default_scene_zones(new.room_id);
  return new;
end;
$$;

revoke all on function public.create_default_scene_zones() from public, anon, authenticated;

create trigger create_default_scene_zones
after insert on public.game_worlds
for each row execute function public.create_default_scene_zones();

do $$
declare
  existing uuid;
begin
  for existing in select w.room_id from public.game_worlds w loop
    perform public.seed_default_scene_zones(existing);
  end loop;
end;
$$;

-- Geschenke tragen ihren Schlüssel ins Inventar
create or replace function public.give_npc_gift(room_code text, gift_id uuid, target_player uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
  gift public.game_npc_gifts%rowtype;
  npc_name text;
  character_name text;
begin
  if target_player is null then
    raise exception 'Invalid NPC gift';
  end if;
  select * into gift from public.game_npc_gifts g
  where g.id = gift_id and g.room_id = target_room and g.given_at is null
  for update;
  if not found then
    raise exception 'NPC gift not found or already given';
  end if;
  select c.name into character_name
  from public.game_room_members m
  join public.game_characters c on c.room_id = m.room_id and c.user_id = m.user_id
  where m.room_id = target_room and m.user_id = target_player and m.removed_at is null
  for update of m;
  if not found then
    raise exception 'Active player character required';
  end if;
  select p.display_name into npc_name from public.game_npc_profiles p
  where p.room_id = target_room and p.npc_key = gift.npc_key;
  insert into public.game_inventory_items (room_id, user_id, name, quantity, item_key)
  values (target_room, target_player, gift.item_name, gift.quantity, gift.item_key);
  update public.game_npc_gifts g
  set given_to = target_player, given_at = now()
  where g.id = gift.id;
  update public.game_worlds w
  set inventory_version = gen_random_uuid(),
      npc_version = gen_random_uuid(),
      npc_announcement = jsonb_build_object(
        'id', gen_random_uuid(),
        'kind', 'gift',
        'npcKey', gift.npc_key,
        'title', npc_name,
        'text', npc_name || ' übergibt ' || gift.item_name
          || case when gift.quantity > 1 then ' (' || gift.quantity || '×)' else '' end
          || ' an ' || character_name || '.',
        'at', now()
      )
  where w.room_id = target_room;
end;
$$;

-- Tippen auf die Karte. Außerhalb jeder Zone antwortet der Server immer gleich ("none"),
-- damit niemand durch Meldungen die Zonen aufspüren kann.
create function public.tap_scene_position(
  room_code text, target_map text, tap_x double precision, tap_y double precision,
  acting_player uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  is_dm boolean;
  is_table boolean;
  world public.game_worlds%rowtype;
  actor uuid;
  zone public.game_scene_zones%rowtype;
  fx double precision;
  fy double precision;
  dx double precision;
  dy double precision;
  dist double precision;
  inserted integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_map is null or tap_x is null or tap_y is null
    or not (tap_x between 0 and 100 and tap_y between 0 and 100) then
    raise exception 'Invalid scene position';
  end if;
  select r.id, r.dm_id = auth.uid(), public.is_table_session(r.id)
  into target_room, is_dm, is_table
  from public.game_rooms r
  where r.code = room_code and public.can_read_game_world(r.id);
  if target_room is null then
    raise exception 'World not found or access denied';
  end if;
  if is_dm then
    return jsonb_build_object('result', 'none', 'message', null);
  end if;
  select * into world from public.game_worlds w where w.room_id = target_room;
  if public.scene_map(world.campaign_scene) is distinct from target_map then
    return jsonb_build_object('result', 'none', 'message', null);
  end if;
  select * into zone from public.game_scene_zones z
  where z.room_id = target_room and z.map_id = target_map and z.active
    and tap_x between z.x and z.x + z.w and tap_y between z.y and z.y + z.h
    and (z.requires_flag is null or exists (
      select 1 from public.game_world_flags f
      where f.room_id = z.room_id and f.flag = z.requires_flag
    ))
  order by z.w * z.h, z.id
  limit 1;
  if not found then
    return jsonb_build_object('result', 'none', 'message', null);
  end if;

  if is_table then
    if not world.table_moves then
      return jsonb_build_object('result', 'none', 'message', null);
    end if;
    actor := acting_player;
    if actor is null then
      return jsonb_build_object('result', 'need_player', 'message', 'Tippe zuerst eine Figur an.');
    end if;
    if not exists (
      select 1 from public.game_room_members m
      where m.room_id = target_room and m.user_id = actor and m.removed_at is null
    ) then
      raise exception 'Active player required';
    end if;
  else
    actor := auth.uid();
  end if;

  select t.x, t.y into fx, fy from public.game_map_tokens t
  where t.room_id = target_room and t.user_id = actor and t.map_id = target_map and t.active;
  if not found then
    return jsonb_build_object('result', 'none', 'message', null);
  end if;
  dx := greatest(zone.x - fx, 0, fx - (zone.x + zone.w));
  dy := greatest(zone.y - fy, 0, fy - (zone.y + zone.h));
  -- Die Karte ist 3:2; die Höhe zählt umgerechnet auf Breitenprozent
  dist := sqrt(dx * dx + (dy * 2 / 3) * (dy * 2 / 3));
  if dist > zone.radius then
    return jsonb_build_object('result', 'far', 'message', zone.far_text);
  end if;

  if zone.sets_flag is not null and exists (
    select 1 from public.game_world_flags f
    where f.room_id = target_room and f.flag = zone.sets_flag
  ) then
    return jsonb_build_object('result', 'done', 'message', zone.done_text);
  end if;

  if zone.requires_item is not null and not exists (
    select 1 from public.game_inventory_items i
    where i.room_id = target_room and i.user_id = actor
      and (i.item_key = zone.requires_item or lower(i.name) = lower(zone.requires_item))
  ) then
    return jsonb_build_object('result', 'missing', 'message', zone.missing_text);
  end if;

  perform 1 from public.game_worlds w where w.room_id = target_room for update;
  if zone.sets_flag is not null then
    insert into public.game_world_flags (room_id, flag)
    values (target_room, zone.sets_flag)
    on conflict do nothing;
    get diagnostics inserted = row_count;
    if inserted = 0 then
      return jsonb_build_object('result', 'done', 'message', zone.done_text);
    end if;
  end if;
  update public.game_worlds w
  set npc_version = gen_random_uuid(),
      npc_announcement = jsonb_build_object(
        'id', gen_random_uuid(),
        'kind', 'scene',
        'title', zone.name,
        'text', zone.success_text,
        'at', now()
      )
  where w.room_id = target_room;
  return jsonb_build_object('result', 'ok', 'message', null);
end;
$$;

create function public.get_scene_editor(room_code text, target_map text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
begin
  return jsonb_build_object(
    'roomId', target_room,
    'zones', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', z.id, 'name', z.name, 'map', z.map_id,
        'x', z.x, 'y', z.y, 'w', z.w, 'h', z.h, 'radius', z.radius, 'active', z.active,
        'requiresItem', z.requires_item, 'requiresFlag', z.requires_flag,
        'setsFlag', z.sets_flag, 'successText', z.success_text,
        'missingText', z.missing_text, 'farText', z.far_text, 'doneText', z.done_text
      ) order by z.created_at, z.id), '[]'::jsonb)
      from public.game_scene_zones z
      where z.room_id = target_room and z.map_id = target_map
    ),
    'flags', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'flag', f.flag,
        'set', exists (
          select 1 from public.game_world_flags g
          where g.room_id = target_room and g.flag = f.flag
        )
      ) order by f.flag), '[]'::jsonb)
      from (
        select z.sets_flag as flag from public.game_scene_zones z
        where z.room_id = target_room and z.sets_flag is not null
        union
        select z.requires_flag from public.game_scene_zones z
        where z.room_id = target_room and z.requires_flag is not null
        union
        select g.flag from public.game_world_flags g where g.room_id = target_room
      ) f
    )
  );
end;
$$;

create function public.save_scene_zone(room_code text, zone_id uuid, zone_data jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
  z_map text;
  z_name text;
  z_x double precision;
  z_y double precision;
  z_w double precision;
  z_h double precision;
  z_radius double precision;
  z_active boolean;
  z_item text;
  z_requires text;
  z_sets text;
  z_success text;
  z_missing text;
  z_far text;
  z_done text;
  result_id uuid;
begin
  begin
    z_map := zone_data ->> 'map';
    z_name := btrim(zone_data ->> 'name');
    z_x := (zone_data ->> 'x')::double precision;
    z_y := (zone_data ->> 'y')::double precision;
    z_w := (zone_data ->> 'w')::double precision;
    z_h := (zone_data ->> 'h')::double precision;
    z_radius := (zone_data ->> 'radius')::double precision;
    z_active := (zone_data ->> 'active')::boolean;
    z_item := nullif(btrim(coalesce(zone_data ->> 'requiresItem', '')), '');
    z_requires := nullif(btrim(coalesce(zone_data ->> 'requiresFlag', '')), '');
    z_sets := nullif(btrim(coalesce(zone_data ->> 'setsFlag', '')), '');
    z_success := btrim(zone_data ->> 'successText');
    z_missing := nullif(btrim(coalesce(zone_data ->> 'missingText', '')), '');
    z_far := nullif(btrim(coalesce(zone_data ->> 'farText', '')), '');
    z_done := nullif(btrim(coalesce(zone_data ->> 'doneText', '')), '');
  exception when others then
    raise exception 'Invalid scene zone';
  end;
  if z_map is null or z_map not in ('tavern', 'hut', 'forest_edge', 'forest_encounter',
      'forest_fork', 'owl_bridge', 'glow_mushrooms')
    or z_name is null or char_length(z_name) not between 1 and 40
    or z_x is null or z_y is null or z_w is null or z_h is null or z_radius is null
    or z_active is null
    or z_x not between 0 and 100 or z_y not between 0 and 100
    or z_w not between 1 and 100 or z_h not between 1 and 100
    or z_x + z_w > 100.001 or z_y + z_h > 100.001
    or z_radius not between 0 and 100
    or (z_item is not null and char_length(z_item) > 80)
    or (z_requires is not null and z_requires !~ '^[a-z0-9_]{1,40}$')
    or (z_sets is not null and z_sets !~ '^[a-z0-9_]{1,40}$')
    or z_success is null or char_length(z_success) not between 1 and 400
    or (z_missing is not null and char_length(z_missing) > 400)
    or (z_far is not null and char_length(z_far) > 400)
    or (z_done is not null and char_length(z_done) > 400) then
    raise exception 'Invalid scene zone';
  end if;
  if zone_id is null then
    if (select count(*) from public.game_scene_zones z where z.room_id = target_room) >= 60 then
      raise exception 'Too many scene zones';
    end if;
    insert into public.game_scene_zones (
      room_id, map_id, name, x, y, w, h, radius, active, requires_item, requires_flag,
      sets_flag, success_text, missing_text, far_text, done_text
    ) values (
      target_room, z_map, z_name, z_x, z_y, z_w, z_h, z_radius, z_active, z_item, z_requires,
      z_sets, z_success, z_missing, z_far, z_done
    ) returning id into result_id;
  else
    update public.game_scene_zones z
    set map_id = z_map, name = z_name, x = z_x, y = z_y, w = z_w, h = z_h, radius = z_radius,
        active = z_active, requires_item = z_item, requires_flag = z_requires,
        sets_flag = z_sets, success_text = z_success, missing_text = z_missing,
        far_text = z_far, done_text = z_done
    where z.id = zone_id and z.room_id = target_room
    returning z.id into result_id;
    if result_id is null then
      raise exception 'Scene zone not found or access denied';
    end if;
  end if;
  return result_id;
end;
$$;

create function public.delete_scene_zone(room_code text, zone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
begin
  delete from public.game_scene_zones z where z.id = zone_id and z.room_id = target_room;
  if not found then
    raise exception 'Scene zone not found or access denied';
  end if;
end;
$$;

-- Löst eine Zone ohne Figur, Abstand und Gegenstand aus, um sie zu testen
create function public.test_scene_zone(room_code text, zone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
  zone public.game_scene_zones%rowtype;
begin
  select * into zone from public.game_scene_zones z
  where z.id = zone_id and z.room_id = target_room;
  if not found then
    raise exception 'Scene zone not found or access denied';
  end if;
  if zone.sets_flag is not null then
    insert into public.game_world_flags (room_id, flag)
    values (target_room, zone.sets_flag)
    on conflict do nothing;
  end if;
  update public.game_worlds w
  set npc_version = gen_random_uuid(),
      npc_announcement = jsonb_build_object(
        'id', gen_random_uuid(),
        'kind', 'scene',
        'title', zone.name,
        'text', zone.success_text,
        'at', now()
      )
  where w.room_id = target_room;
end;
$$;

create function public.set_world_flag(room_code text, flag_name text, flag_value boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
begin
  if flag_name is null or flag_name !~ '^[a-z0-9_]{1,40}$' or flag_value is null then
    raise exception 'Invalid world flag';
  end if;
  if flag_value then
    insert into public.game_world_flags (room_id, flag)
    values (target_room, flag_name)
    on conflict do nothing;
  else
    delete from public.game_world_flags f
    where f.room_id = target_room and f.flag = flag_name;
  end if;
  perform public.touch_npc_version(target_room);
end;
$$;

revoke all on function public.tap_scene_position(text, text, double precision, double precision, uuid) from public, anon;
revoke all on function public.get_scene_editor(text, text) from public, anon;
revoke all on function public.save_scene_zone(text, uuid, jsonb) from public, anon;
revoke all on function public.delete_scene_zone(text, uuid) from public, anon;
revoke all on function public.test_scene_zone(text, uuid) from public, anon;
revoke all on function public.set_world_flag(text, text, boolean) from public, anon;
grant execute on function public.tap_scene_position(text, text, double precision, double precision, uuid) to authenticated;
grant execute on function public.get_scene_editor(text, text) to authenticated;
grant execute on function public.save_scene_zone(text, uuid, jsonb) to authenticated;
grant execute on function public.delete_scene_zone(text, uuid) to authenticated;
grant execute on function public.test_scene_zone(text, uuid) to authenticated;
grant execute on function public.set_world_flag(text, text, boolean) to authenticated;

commit;

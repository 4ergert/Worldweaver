begin;

-- Bekannte Gegenstandsnamen bekommen automatisch ihren Schlüssel, damit Szenenzonen sie erkennen,
-- auch wenn der DM den Gegenstand neu anlegt.
create function public.item_key_for(item_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case pg_catalog.lower(pg_catalog.btrim(coalesce(item_name, '')))
    when 'laterne' then 'lantern'
    else null
  end;
$$;

revoke all on function public.item_key_for(text) from public, anon, authenticated;

update public.game_npc_gifts
set item_key = public.item_key_for(item_name)
where item_key is null and public.item_key_for(item_name) is not null;

create or replace function public.save_npc_gift(
  room_code text, target_npc text, gift_id uuid, gift_name text, gift_quantity integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
  clean_name text := btrim(coalesce(gift_name, ''));
begin
  if char_length(clean_name) not between 1 and 80
    or gift_quantity is null or gift_quantity not between 1 and 99 then
    raise exception 'Invalid NPC gift';
  end if;
  if gift_id is null then
    if not exists (
      select 1 from public.game_npc_profiles p
      where p.room_id = target_room and p.npc_key = target_npc
    ) then
      raise exception 'NPC not found or access denied';
    end if;
    if (select count(*) from public.game_npc_gifts g
        where g.room_id = target_room and g.npc_key = target_npc) >= 12 then
      raise exception 'Too many NPC gifts';
    end if;
    insert into public.game_npc_gifts (room_id, npc_key, item_name, quantity, item_key)
    values (target_room, target_npc, clean_name, gift_quantity, public.item_key_for(clean_name));
  else
    update public.game_npc_gifts g
    set item_name = clean_name, quantity = gift_quantity,
        item_key = coalesce(public.item_key_for(clean_name), g.item_key)
    where g.id = gift_id and g.room_id = target_room and g.given_at is null;
    if not found then
      raise exception 'NPC gift not found or already given';
    end if;
  end if;
  perform public.touch_npc_version(target_room);
end;
$$;

-- Ein Gegenstand lässt sich erneut übergeben, etwa wenn er aus dem Inventar gelöscht wurde.
-- Die Spielleitung entscheidet, ob das sinnvoll ist; es entsteht jedes Mal ein neuer Eintrag.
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
  where g.id = gift_id and g.room_id = target_room
  for update;
  if not found then
    raise exception 'NPC gift not found or access denied';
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
  values (
    target_room, target_player, gift.item_name, gift.quantity,
    coalesce(gift.item_key, public.item_key_for(gift.item_name))
  );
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

commit;

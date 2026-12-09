begin;

alter table public.game_worlds
  add column campaign_scene text not null default 'tavern'
  check (campaign_scene in ('tavern', 'forest_edge'));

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
    'startLocation', w.start_location, 'campaignScene', w.campaign_scene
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
    'startLocation', w.start_location, 'campaignScene', w.campaign_scene
  ) into result;
  if result is null then
    raise exception 'World not found or access denied';
  end if;
  return result;
end;
$$;

create function public.get_campaign_scene_dm(room_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  scene text;
  notes text;
begin
  select w.campaign_scene into scene
  from public.game_worlds w
  join public.game_rooms r on r.id = w.room_id
  where r.code = room_code and r.dm_id = auth.uid();
  if scene is null then
    raise exception 'World not found or access denied';
  end if;
  notes := case scene
    when 'tavern' then
      'Mara bittet die Gruppe, ihre Tochter Leni zu suchen. Leni wollte Heilkräuter für einen kranken Nachbarn sammeln. Mara übergibt ihren roten Schal; Leni trägt einen Korb und eine kleine Messingglocke. Der Förster kann eine Laterne leihen.'
    when 'forest_edge' then
      'Am Waldrand führen kleine Fußspuren und Korbabdrücke in den Wald. Ein zerknickter Heilkräuterzweig liegt am Weg. Ein vermeintliches Klingeln stammt von einer Glockenblume. Lass die Gruppe beschreiben, was sie wahrnimmt; eine Probe ist zum Weiterkommen nicht nötig.'
  end;
  return jsonb_build_object('scene', scene, 'notes', notes);
end;
$$;

create function public.set_campaign_scene(room_code text, target_scene text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if target_scene is null or target_scene not in ('tavern', 'forest_edge') then
    raise exception 'Invalid campaign scene';
  end if;
  update public.game_worlds w
  set campaign_scene = target_scene
  where w.room_id = (
    select r.id from public.game_rooms r where r.code = room_code and r.dm_id = auth.uid()
  );
  if not found then
    raise exception 'World not found or access denied';
  end if;
  return public.get_campaign_scene_dm(room_code);
end;
$$;

revoke all on function public.get_campaign_scene_dm(text) from public, anon;
revoke all on function public.set_campaign_scene(text, text) from public, anon;
grant execute on function public.get_campaign_scene_dm(text) to authenticated;
grant execute on function public.set_campaign_scene(text, text) to authenticated;

commit;

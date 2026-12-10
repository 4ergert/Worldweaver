begin;

alter table public.game_worlds
  drop constraint if exists game_worlds_campaign_scene_check;

alter table public.game_worlds
  add constraint game_worlds_campaign_scene_check
  check (campaign_scene in ('tavern', 'forest_edge', 'forest_encounter', 'owl_bridge'));

create or replace function public.get_campaign_scene_dm(room_code text)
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
    when 'forest_encounter' then
      'Drei schwache Schattenwesen treten aus dem Nebel und versuchen, die Laterne zu verdecken. Nutze passende Werte für drei schwache Gegner aus dem verwendeten Regelsystem. Ohne Regelsystem: Erzähle den Kampf über drei Runden, in denen jeder Charakter eine hilfreiche Handlung beschreibt. Licht, Ablenkung und Zusammenarbeit können die Wesen ebenso zurückdrängen wie ein Kampf. Bei Rückzug finden die Charaktere später einen anderen Weg. Nach dem Kampf ist aus der Ferne Lenis Messingglocke zu hören.'
    when 'owl_bridge' then
      'Vor der Steinbrücke sitzt eine steinerne Eule. Sie fragt: „Ich bin immer bei dir, doch du kannst mich nicht festhalten. Wenn du rennst, werde ich schneller. Wenn du zur Ruhe kommst, werde ich langsamer. Was bin ich?“ Lösung: der Atem. Bei Bedarf legt die Eule eine Klaue an ihre Brust und hebt und senkt sie langsam. Eine falsche Antwort hat keine gefährlichen Folgen.'
  end;
  return jsonb_build_object('scene', scene, 'notes', notes);
end;
$$;

create or replace function public.set_campaign_scene(room_code text, target_scene text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_scene text;
begin
  if target_scene is null or target_scene not in ('tavern', 'forest_edge', 'forest_encounter', 'owl_bridge') then
    raise exception 'Invalid campaign scene';
  end if;
  select w.campaign_scene into current_scene
  from public.game_worlds w
  join public.game_rooms r on r.id = w.room_id
  where r.code = room_code and r.dm_id = auth.uid()
  for update of w;
  if current_scene is null then
    raise exception 'World not found or access denied';
  end if;
  if not (
    (current_scene = 'tavern' and target_scene = 'forest_edge')
    or (current_scene = 'forest_edge' and target_scene in ('tavern', 'forest_encounter'))
    or (current_scene = 'forest_encounter' and target_scene in ('forest_edge', 'owl_bridge'))
    or (current_scene = 'owl_bridge' and target_scene = 'forest_encounter')
  ) then
    raise exception 'Invalid campaign transition';
  end if;
  update public.game_worlds
  set campaign_scene = target_scene
  where room_id = (
    select r.id from public.game_rooms r where r.code = room_code and r.dm_id = auth.uid()
  );
  return public.get_campaign_scene_dm(room_code);
end;
$$;

commit;

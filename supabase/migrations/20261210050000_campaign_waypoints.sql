begin;

alter table public.game_worlds drop constraint game_worlds_campaign_scene_check;
update public.game_worlds set campaign_scene = 'owl_bridge' where campaign_scene = 'witch_clearing';
alter table public.game_worlds add constraint game_worlds_campaign_scene_check
  check (campaign_scene in ('tavern', 'forest_edge', 'forest_encounter', 'forest_fork',
    'owl_bridge', 'baba_yaga_hut', 'glow_mushrooms', 'campaign_ending'));

alter table public.game_map_tokens drop constraint game_map_tokens_map_id_check;
alter table public.game_map_tokens add constraint game_map_tokens_map_id_check
  check (map_id in ('tavern', 'hut', 'forest_edge', 'forest_encounter', 'forest_fork',
    'owl_bridge', 'glow_mushrooms'));

create or replace function public.sync_game_map_tokens()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_map_tokens (room_id, user_id, map_id, display_name, active, x, y)
  select new.room_id, new.user_id, maps.map_id,
    case when new.removed_at is null then new.display_name else '' end,
    new.removed_at is null,
    30 + (('x' || substr(md5(new.user_id::text), 1, 2))::bit(8)::integer % 41),
    55 + (('x' || substr(md5(new.user_id::text), 3, 2))::bit(8)::integer % 21)
  from (values ('tavern'), ('hut'), ('forest_edge'), ('forest_encounter'),
    ('forest_fork'), ('owl_bridge'), ('glow_mushrooms')) as maps(map_id)
  on conflict (room_id, user_id, map_id)
  do update set display_name = excluded.display_name, active = excluded.active;
  return new;
end;
$$;

insert into public.game_map_tokens (room_id, user_id, map_id, display_name, active, x, y)
select m.room_id, m.user_id, maps.map_id,
  case when m.removed_at is null then m.display_name else '' end,
  m.removed_at is null,
  30 + (('x' || substr(md5(m.user_id::text), 1, 2))::bit(8)::integer % 41),
  55 + (('x' || substr(md5(m.user_id::text), 3, 2))::bit(8)::integer % 21)
from public.game_room_members m
cross join (values ('forest_fork'), ('glow_mushrooms')) as maps(map_id)
on conflict (room_id, user_id, map_id) do nothing;

create or replace function public.move_game_map_token(
  room_code text, target_user uuid, target_map text, target_x double precision, target_y double precision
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
  if target_map is null or target_map not in ('tavern', 'hut', 'forest_edge', 'forest_encounter',
      'forest_fork', 'owl_bridge', 'glow_mushrooms')
    or target_x is null or target_y is null
    or not (target_x between 5 and 95 and target_y between 5 and 95) then
    raise exception 'Invalid map position';
  end if;
  update public.game_map_tokens t
  set x = target_x, y = target_y
  from public.game_rooms r
  where r.id = t.room_id and r.code = room_code
    and t.user_id = target_user and t.map_id = target_map and t.active
    and (r.dm_id = auth.uid() or (
      t.user_id = auth.uid() and exists (
        select 1 from public.game_room_members m
        where m.room_id = r.id and m.user_id = auth.uid() and m.removed_at is null
      )
    ));
  if not found then
    raise exception 'Token not found or access denied';
  end if;
end;
$$;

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
  from public.game_worlds w join public.game_rooms r on r.id = w.room_id
  where r.code = room_code and r.dm_id = auth.uid();
  if scene is null then
    raise exception 'World not found or access denied';
  end if;
  notes := case scene
    when 'tavern' then
      'Mara bittet die Gruppe, ihre zwölfjährige Tochter Leni zu suchen. Sie wollte Kräuter für einen kranken Nachbarn sammeln. Mara übergibt Lenis roten Schal; Leni trägt einen Korb und eine kleine Messingglocke. Der Förster leiht eine Laterne und warnt, der Wald wiederhole manchmal eigene Ängste.'
    when 'forest_edge' then
      'Im Schlamm liegen kleine Fußspuren und Korbabdrücke, etwas weiter ein zerknickter Heilkräuterzweig. Das leise Klingeln stammt von einer Glockenblume. Jeder Charakter kann beschreiben, worauf er achtet; der Weg ist auch ohne Probe zu finden.'
    when 'forest_encounter' then
      'Drei schwache Schattenwesen flüstern „Ihr seid zu spät“ und „Ihr habt den falschen Weg genommen“ und versuchen, die Laterne zu verdecken. Nutze passende Werte für schwache Gegner oder erzähle die Begegnung über drei Runden. Licht, Ablenkung und Zusammenarbeit können sie ebenso zurückdrängen wie ein Kampf. Bei Rückzug findet die Gruppe später einen anderen Weg. Danach ist aus der Ferne eine echte Messingglocke zu hören.'
    when 'forest_fork' then
      'Drei Wege führen zur Steinbrücke: Der breite Weg mit Schleifspuren führt zu einer verlassenen Köhlerhütte mit trockenem Holz und einer zweiten Laterne. Der schmale Weg mit zerbrochenen Zweigen führt zu einem in Ranken gefangenen Reh; befreit läuft es ein Stück voraus und wartet. Am überwucherten Weg hängt ein roter Wollfaden wie an Lenis Schal. Die Gruppe darf umkehren oder Wege verbinden.'
    when 'owl_bridge' then
      'Eine steinerne Eule öffnet die Augen und fragt: „Ich bin immer bei dir, doch du kannst mich nicht festhalten. Wenn du rennst, werde ich schneller. Wenn du zur Ruhe kommst, werde ich langsamer. Was bin ich?“ Lösung: der Atem. Bei der Lösung öffnet sie die Flügel und gibt den Weg frei. Als Hinweis legt sie eine Klaue auf ihre Brust und hebt und senkt sie langsam.'
    when 'baba_yaga_hut' then
      'Baba Jaga öffnet: „So viele Schritte. Und alle haben es eilig.“ Leni sitzt drinnen beim Tee; ihr Fuß ist verbunden. Baba Jaga hat sie nach einem Sturz gefunden und versorgt und den Kräuterkorb aufgehoben. Leni möchte heim, aber vor den Fenstern sammeln sich Schatten. Baba Jaga bietet an, alle zu begleiten; für ihre Weglaterne bittet sie die Gruppe, mit ihr drei Glühpilze zu holen.'
    when 'glow_mushrooms' then
      'Auf der Lichtung hinter dem Haus liegen drei Pilze: Unter einem umgestürzten Baum leuchtet der erste; gemeinsam kann die Gruppe den Stamm anheben. Der zweite wächst auf einem Stein im stillen Teich; wer wartet, entdeckt einen flachen Pfad unter Wasser. Vor dem dritten sitzt ein größeres Schattenwesen mit einem Dorn in der Klaue. Ablenken, Vertreiben oder Helfen sind möglich; ohne Dorn tritt es zurück. Mit den drei Pilzen leuchtet Baba Jagas Laterne golden.'
    when 'campaign_ending' then
      'Baba Jaga führt Leni und die Gruppe durch den Wald; die Schatten bleiben am Rand des Lichts. Mara schließt Leni in die Arme, Leni überreicht dem kranken Nachbarn die Kräuter und Mara lädt zur Mahlzeit ein. Baba Jaga schenkt der Gruppe einen Glühpilz im Glas: „Manchmal sieht man den Weg erst, wenn man aufhört zu rennen.“ Jede Figur kann teilen, was ihr auffiel, oder den Abend still genießen.'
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
  scenes constant text[] := array['tavern', 'forest_edge', 'forest_encounter', 'forest_fork',
    'owl_bridge', 'baba_yaga_hut', 'glow_mushrooms', 'campaign_ending'];
  current_scene text;
begin
  if target_scene is null or array_position(scenes, target_scene) is null then
    raise exception 'Invalid campaign scene';
  end if;
  select w.campaign_scene into current_scene
  from public.game_worlds w join public.game_rooms r on r.id = w.room_id
  where r.code = room_code and r.dm_id = auth.uid()
  for update of w;
  if current_scene is null then
    raise exception 'World not found or access denied';
  end if;
  if abs(array_position(scenes, current_scene) - array_position(scenes, target_scene)) <> 1 then
    raise exception 'Invalid campaign transition';
  end if;
  update public.game_worlds set campaign_scene = target_scene
  where room_id = (select r.id from public.game_rooms r where r.code = room_code and r.dm_id = auth.uid());
  return public.get_campaign_scene_dm(room_code);
end;
$$;

commit;

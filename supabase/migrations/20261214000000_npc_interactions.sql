begin;

-- NSC-Interaktion: Karte beim Antippen, vom DM freigegebene Gesprächsoptionen und Gegenstände.
-- Die Texte gelten pro NSC für die ganze Kampagne, der DM kann sie jederzeit überschreiben.
-- Antworten und Übergaben erscheinen als Einblendung bei der ganzen Gruppe (game_worlds.npc_announcement).
alter table public.game_worlds
  add column npc_version uuid not null default gen_random_uuid(),
  add column npc_announcement jsonb;

create table public.game_npc_profiles (
  room_id uuid not null references public.game_worlds(room_id) on delete cascade,
  npc_key text not null check (char_length(npc_key) between 1 and 80),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  role text not null default '' check (char_length(role) <= 80),
  description text not null default '' check (char_length(description) <= 600),
  primary key (room_id, npc_key)
);

create table public.game_npc_topics (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  npc_key text not null,
  question text not null check (char_length(btrim(question)) between 1 and 120),
  answer text not null check (char_length(btrim(answer)) between 1 and 600),
  released boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  foreign key (room_id, npc_key)
    references public.game_npc_profiles(room_id, npc_key) on delete cascade
);

create index game_npc_topics_npc on public.game_npc_topics (room_id, npc_key);

create table public.game_npc_gifts (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  npc_key text not null,
  item_name text not null check (
    char_length(btrim(item_name)) between 1 and 80 and item_name = btrim(item_name)
  ),
  quantity integer not null default 1 check (quantity between 1 and 99),
  given_to uuid,
  given_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (room_id, npc_key)
    references public.game_npc_profiles(room_id, npc_key) on delete cascade
);

create index game_npc_gifts_npc on public.game_npc_gifts (room_id, npc_key);

alter table public.game_npc_profiles enable row level security;
alter table public.game_npc_topics enable row level security;
alter table public.game_npc_gifts enable row level security;
revoke all on public.game_npc_profiles from public, anon, authenticated;
revoke all on public.game_npc_topics from public, anon, authenticated;
revoke all on public.game_npc_gifts from public, anon, authenticated;

create function public.seed_default_npc_profiles(target_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_npc_profiles (room_id, npc_key, display_name, role, description)
  values
    (target_room, 'mara', 'Mara', 'Wirtin der kleinen Taverne',
      'Mara macht sich große Sorgen um ihre zwölfjährige Tochter Leni. Leni wollte Kräuter für einen kranken Nachbarn sammeln und ist nicht zurückgekehrt.'),
    (target_room, 'forester', 'Förster', 'Kennt den Düsterwald',
      'Der Förster kennt den Düsterwald seit vielen Jahren. Er leiht der Gruppe eine Laterne und warnt vor dem Wald.'),
    (target_room, 'baba_yaga', 'Baba Jaga', 'Hexe im Wald',
      'Baba Jaga wirkt streng, ist aber ruhig und hilfsbereit. Sie hat Leni nach einem Sturz gefunden und versorgt.'),
    (target_room, 'leni', 'Leni', 'Tochter der Wirtin',
      'Leni ist zwölf Jahre alt, trägt einen Korb und eine kleine Messingglocke. Ihr Fuß ist verbunden.'),
    (target_room, 'shadow_1', 'Schatten 1', 'Schattenwesen',
      'Ein schwaches Schattenwesen. Es flüstert und versucht, die Laterne zu verdecken.'),
    (target_room, 'shadow_2', 'Schatten 2', 'Schattenwesen',
      'Ein schwaches Schattenwesen. Es flüstert und versucht, die Laterne zu verdecken.'),
    (target_room, 'shadow_3', 'Schatten 3', 'Schattenwesen',
      'Ein schwaches Schattenwesen. Es flüstert und versucht, die Laterne zu verdecken.')
  on conflict (room_id, npc_key) do nothing;

  if not exists (select 1 from public.game_npc_topics t where t.room_id = target_room) then
    insert into public.game_npc_topics (room_id, npc_key, question, answer, sort_order)
    values
      (target_room, 'mara', 'Wo hast du Leni zuletzt gesehen?',
        'Heute Morgen am Hintereingang. Sie hatte ihren Korb dabei und wollte Kräuter für unseren kranken Nachbarn sammeln. Sie trägt einen roten Schal.', 1),
      (target_room, 'mara', 'Was für ein Mädchen ist Leni?',
        'Zwölf Jahre alt, neugierig und mutig, manchmal zu mutig. An ihrem Korb hängt eine kleine Messingglocke, die man schon von Weitem hört.', 2),
      (target_room, 'forester', 'Was ist mit dem Wald los?',
        'Der Wald wiederholt manchmal die eigenen Ängste der Leute. Bleibt zusammen und lasst die Laterne nicht ausgehen.', 1),
      (target_room, 'baba_yaga', 'Wo ist Leni?',
        'Drinnen, beim Tee. Ihr Fuß ist verbunden, ich habe sie nach einem Sturz gefunden.', 1),
      (target_room, 'baba_yaga', 'Wie bringen wir Leni sicher heim?',
        'Holt mit mir drei Glühpilze für meine Weglaterne. Dann begleite ich euch alle.', 2),
      (target_room, 'leni', 'Was ist passiert?',
        'Ich bin gestürzt und habe mir den Fuß verletzt. Baba Jaga hat mich gefunden und meinen Kräuterkorb aufgehoben.', 1),
      (target_room, 'shadow_1', 'Was flüstert es?', 'Ihr seid zu spät …', 1),
      (target_room, 'shadow_2', 'Was flüstert es?', 'Ihr habt den falschen Weg genommen …', 1);
  end if;

  if not exists (select 1 from public.game_npc_gifts g where g.room_id = target_room) then
    insert into public.game_npc_gifts (room_id, npc_key, item_name, quantity)
    values
      (target_room, 'mara', 'Lenis roter Schal', 1),
      (target_room, 'forester', 'Laterne', 1),
      (target_room, 'baba_yaga', 'Glühpilz im Glas', 1);
  end if;
end;
$$;

revoke all on function public.seed_default_npc_profiles(uuid) from public, anon, authenticated;

create function public.create_default_npc_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_default_npc_profiles(new.room_id);
  return new;
end;
$$;

revoke all on function public.create_default_npc_profiles() from public, anon, authenticated;

create trigger create_default_npc_profiles
after insert on public.game_worlds
for each row execute function public.create_default_npc_profiles();

do $$
declare
  existing uuid;
begin
  for existing in select w.room_id from public.game_worlds w loop
    perform public.seed_default_npc_profiles(existing);
  end loop;
end;
$$;

-- Hilfsfunktion: der DM der Gruppe, sonst Fehler
create function public.require_npc_dm(room_code text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_room uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id into target_room from public.game_rooms r
  where r.code = room_code and r.dm_id = auth.uid();
  if target_room is null then
    raise exception 'World not found or access denied';
  end if;
  return target_room;
end;
$$;

revoke all on function public.require_npc_dm(text) from public, anon, authenticated;

create function public.touch_npc_version(target_room uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.game_worlds set npc_version = gen_random_uuid() where room_id = target_room;
$$;

revoke all on function public.touch_npc_version(uuid) from public, anon, authenticated;

create function public.get_npc_profile(room_code text, target_npc text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  is_dm boolean;
  profile public.game_npc_profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id, r.dm_id = auth.uid() into target_room, is_dm
  from public.game_rooms r
  where r.code = room_code and public.can_read_game_world(r.id);
  if target_room is null then
    raise exception 'World not found or access denied';
  end if;
  select * into profile from public.game_npc_profiles p
  where p.room_id = target_room and p.npc_key = target_npc
    and (is_dm or exists (
      select 1 from public.game_npc_tokens t
      where t.room_id = p.room_id and t.npc_key = p.npc_key and t.visible
    ));
  if not found then
    raise exception 'NPC not found or access denied';
  end if;
  return jsonb_build_object(
    'roomId', target_room,
    'key', profile.npc_key,
    'name', profile.display_name,
    'role', profile.role,
    'description', profile.description,
    'topics', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', t.id, 'question', t.question)
          || case when is_dm
            then jsonb_build_object('answer', t.answer, 'released', t.released)
            else '{}'::jsonb end
        order by t.sort_order, t.created_at, t.id
      ), '[]'::jsonb)
      from public.game_npc_topics t
      where t.room_id = target_room and t.npc_key = profile.npc_key and (is_dm or t.released)
    ),
    'gifts', case when is_dm then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.item_name, 'quantity', g.quantity,
        'given', g.given_at is not null
      ) order by g.created_at, g.id), '[]'::jsonb)
      from public.game_npc_gifts g
      where g.room_id = target_room and g.npc_key = profile.npc_key
    ) else '[]'::jsonb end
  );
end;
$$;

create function public.list_npc_profiles(room_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
begin
  return jsonb_build_object('roomId', target_room, 'npcs', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'key', p.npc_key, 'name', p.display_name, 'role', p.role
    ) order by p.display_name, p.npc_key), '[]'::jsonb)
    from public.game_npc_profiles p where p.room_id = target_room
  ));
end;
$$;

create function public.save_npc_profile(
  room_code text, target_npc text, new_role text, new_description text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
begin
  if new_role is null or char_length(new_role) > 80
    or new_description is null or char_length(new_description) > 600 then
    raise exception 'Invalid NPC profile';
  end if;
  update public.game_npc_profiles p
  set role = btrim(new_role), description = btrim(new_description)
  where p.room_id = target_room and p.npc_key = target_npc;
  if not found then
    raise exception 'NPC not found or access denied';
  end if;
  perform public.touch_npc_version(target_room);
end;
$$;

create function public.save_npc_topic(
  room_code text, target_npc text, topic_id uuid,
  topic_question text, topic_answer text, topic_released boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
  clean_question text := btrim(coalesce(topic_question, ''));
  clean_answer text := btrim(coalesce(topic_answer, ''));
begin
  if char_length(clean_question) not between 1 and 120
    or char_length(clean_answer) not between 1 and 600
    or topic_released is null then
    raise exception 'Invalid NPC topic';
  end if;
  if topic_id is null then
    if not exists (
      select 1 from public.game_npc_profiles p
      where p.room_id = target_room and p.npc_key = target_npc
    ) then
      raise exception 'NPC not found or access denied';
    end if;
    if (select count(*) from public.game_npc_topics t
        where t.room_id = target_room and t.npc_key = target_npc) >= 12 then
      raise exception 'Too many NPC topics';
    end if;
    insert into public.game_npc_topics (room_id, npc_key, question, answer, released, sort_order)
    values (
      target_room, target_npc, clean_question, clean_answer, topic_released,
      coalesce((select max(t.sort_order) from public.game_npc_topics t
        where t.room_id = target_room and t.npc_key = target_npc), 0) + 1
    );
  else
    update public.game_npc_topics t
    set question = clean_question, answer = clean_answer, released = topic_released
    where t.id = topic_id and t.room_id = target_room;
    if not found then
      raise exception 'NPC topic not found or access denied';
    end if;
  end if;
  perform public.touch_npc_version(target_room);
end;
$$;

create function public.set_npc_topic_released(
  room_code text, topic_id uuid, topic_released boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
begin
  if topic_released is null then
    raise exception 'Invalid NPC topic';
  end if;
  update public.game_npc_topics t set released = topic_released
  where t.id = topic_id and t.room_id = target_room;
  if not found then
    raise exception 'NPC topic not found or access denied';
  end if;
  perform public.touch_npc_version(target_room);
end;
$$;

create function public.delete_npc_topic(room_code text, topic_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
begin
  delete from public.game_npc_topics t where t.id = topic_id and t.room_id = target_room;
  if not found then
    raise exception 'NPC topic not found or access denied';
  end if;
  perform public.touch_npc_version(target_room);
end;
$$;

create function public.save_npc_gift(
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
    insert into public.game_npc_gifts (room_id, npc_key, item_name, quantity)
    values (target_room, target_npc, clean_name, gift_quantity);
  else
    update public.game_npc_gifts g
    set item_name = clean_name, quantity = gift_quantity
    where g.id = gift_id and g.room_id = target_room and g.given_at is null;
    if not found then
      raise exception 'NPC gift not found or already given';
    end if;
  end if;
  perform public.touch_npc_version(target_room);
end;
$$;

create function public.delete_npc_gift(room_code text, gift_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
begin
  delete from public.game_npc_gifts g where g.id = gift_id and g.room_id = target_room;
  if not found then
    raise exception 'NPC gift not found or access denied';
  end if;
  perform public.touch_npc_version(target_room);
end;
$$;

create function public.give_npc_gift(room_code text, gift_id uuid, target_player uuid)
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
  insert into public.game_inventory_items (room_id, user_id, name, quantity)
  values (target_room, target_player, gift.item_name, gift.quantity);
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

create function public.ask_npc_topic(room_code text, topic_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  is_dm boolean;
  topic public.game_npc_topics%rowtype;
  npc_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id, r.dm_id = auth.uid() into target_room, is_dm
  from public.game_rooms r
  where r.code = room_code and public.can_read_game_world(r.id);
  if target_room is null then
    raise exception 'World not found or access denied';
  end if;
  select * into topic from public.game_npc_topics t
  where t.id = topic_id and t.room_id = target_room and (is_dm or t.released);
  if not found then
    raise exception 'NPC topic not found or access denied';
  end if;
  select p.display_name into npc_name from public.game_npc_profiles p
  where p.room_id = target_room and p.npc_key = topic.npc_key
    and (is_dm or exists (
      select 1 from public.game_npc_tokens t
      where t.room_id = p.room_id and t.npc_key = p.npc_key and t.visible
    ));
  if npc_name is null then
    raise exception 'NPC topic not found or access denied';
  end if;
  update public.game_worlds w
  set npc_announcement = jsonb_build_object(
    'id', gen_random_uuid(),
    'kind', 'answer',
    'npcKey', topic.npc_key,
    'title', npc_name,
    'question', topic.question,
    'text', topic.answer,
    'at', now()
  )
  where w.room_id = target_room;
end;
$$;

create function public.get_npc_announcement(room_code text)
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
    'roomId', w.room_id,
    'announcement', case
      when w.npc_announcement is not null
        and (w.npc_announcement ->> 'at')::timestamptz > now() - interval '1 hour'
      then w.npc_announcement
      else null end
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

create function public.clear_npc_announcement(room_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid := public.require_npc_dm(room_code);
begin
  update public.game_worlds set npc_announcement = null where room_id = target_room;
end;
$$;

revoke all on function public.get_npc_profile(text, text) from public, anon;
revoke all on function public.list_npc_profiles(text) from public, anon;
revoke all on function public.save_npc_profile(text, text, text, text) from public, anon;
revoke all on function public.save_npc_topic(text, text, uuid, text, text, boolean) from public, anon;
revoke all on function public.set_npc_topic_released(text, uuid, boolean) from public, anon;
revoke all on function public.delete_npc_topic(text, uuid) from public, anon;
revoke all on function public.save_npc_gift(text, text, uuid, text, integer) from public, anon;
revoke all on function public.delete_npc_gift(text, uuid) from public, anon;
revoke all on function public.give_npc_gift(text, uuid, uuid) from public, anon;
revoke all on function public.ask_npc_topic(text, uuid) from public, anon;
revoke all on function public.get_npc_announcement(text) from public, anon;
revoke all on function public.clear_npc_announcement(text) from public, anon;
grant execute on function public.get_npc_profile(text, text) to authenticated;
grant execute on function public.list_npc_profiles(text) to authenticated;
grant execute on function public.save_npc_profile(text, text, text, text) to authenticated;
grant execute on function public.save_npc_topic(text, text, uuid, text, text, boolean) to authenticated;
grant execute on function public.set_npc_topic_released(text, uuid, boolean) to authenticated;
grant execute on function public.delete_npc_topic(text, uuid) to authenticated;
grant execute on function public.save_npc_gift(text, text, uuid, text, integer) to authenticated;
grant execute on function public.delete_npc_gift(text, uuid) to authenticated;
grant execute on function public.give_npc_gift(text, uuid, uuid) to authenticated;
grant execute on function public.ask_npc_topic(text, uuid) to authenticated;
grant execute on function public.get_npc_announcement(text) to authenticated;
grant execute on function public.clear_npc_announcement(text) to authenticated;

commit;

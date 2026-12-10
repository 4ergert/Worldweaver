begin;

alter table public.game_worlds
  add column quest_journal_version uuid not null default gen_random_uuid();

create table public.game_quests (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.game_worlds(room_id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.game_quests enable row level security;
revoke all on public.game_quests from public, anon, authenticated;

create function public.refresh_quests_on_leni_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.map_id = 'hut' and new.npc_key = 'leni'
    and new.visible is distinct from old.visible then
    update public.game_worlds
    set quest_journal_version = gen_random_uuid()
    where room_id = new.room_id;
  end if;
  return new;
end;
$$;

revoke all on function public.refresh_quests_on_leni_change() from public, anon, authenticated;
create trigger refresh_quests_on_leni_change
after update of visible on public.game_npc_tokens
for each row execute function public.refresh_quests_on_leni_change();

create function public.get_quest_journal(room_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  world public.game_worlds%rowtype;
  leni_found boolean;
  quests jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select w.* into world
  from public.game_worlds w join public.game_rooms r on r.id = w.room_id
  where r.code = room_code and public.can_read_game_world(r.id);
  if not found then
    raise exception 'World not found or access denied';
  end if;
  select exists (
    select 1 from public.game_npc_tokens n
    where n.room_id = world.room_id and n.map_id = 'hut'
      and n.npc_key = 'leni' and n.visible
  ) into leni_found;

  quests := jsonb_build_array(jsonb_build_object(
    'id', 'find-leni', 'title', 'Finde Leni',
    'description', 'Hilf Mara, ihre Tochter Leni im Düsterwald zu finden.',
    'completed', leni_found, 'automatic', true
  ));
  if leni_found then
    quests := quests || jsonb_build_array(
      jsonb_build_object(
        'id', 'glow-mushrooms', 'title', 'Sammle drei Glühpilze',
        'description', 'Sammle die Glühpilze für Baba Jagas Weglaterne.',
        'completed', world.collected_glow_mushrooms @> array[1, 2, 3], 'automatic', true
      ),
      jsonb_build_object(
        'id', 'return-leni', 'title', 'Bringe Leni nach Hause',
        'description', 'Begleite Leni zurück zur Taverne.',
        'completed', world.campaign_finale_visible and world.campaign_scene = 'campaign_ending',
        'automatic', true
      )
    );
  end if;

  select quests || coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'title', q.title, 'description', q.description,
    'completed', q.completed, 'automatic', false
  ) order by q.created_at, q.id), '[]'::jsonb) into quests
  from public.game_quests q where q.room_id = world.room_id;
  return jsonb_build_object('roomId', world.room_id, 'quests', quests);
end;
$$;

create function public.save_game_quest(
  room_code text, quest_id uuid, quest_title text, quest_description text, quest_completed boolean
)
returns void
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
  if quest_title is null or char_length(btrim(quest_title)) not between 1 and 100
    or quest_description is null or char_length(quest_description) > 1000
    or quest_completed is null then
    raise exception 'Invalid quest';
  end if;
  update public.game_worlds w set quest_journal_version = gen_random_uuid()
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code and r.dm_id = auth.uid()
  returning w.room_id into target_room;
  if target_room is null then
    raise exception 'World not found or access denied';
  end if;
  if quest_id is null then
    insert into public.game_quests (room_id, title, description, completed)
    values (target_room, btrim(quest_title), quest_description, quest_completed);
  else
    update public.game_quests
    set title = btrim(quest_title), description = quest_description, completed = quest_completed
    where id = quest_id and room_id = target_room;
    if not found then
      raise exception 'Quest not found';
    end if;
  end if;
end;
$$;

create function public.delete_game_quest(room_code text, quest_id uuid)
returns void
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
  update public.game_worlds w set quest_journal_version = gen_random_uuid()
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code and r.dm_id = auth.uid()
  returning w.room_id into target_room;
  if target_room is null then
    raise exception 'World not found or access denied';
  end if;
  delete from public.game_quests where id = quest_id and room_id = target_room;
  if not found then
    raise exception 'Quest not found';
  end if;
end;
$$;

revoke all on function public.get_quest_journal(text) from public, anon;
revoke all on function public.save_game_quest(text, uuid, text, text, boolean) from public, anon;
revoke all on function public.delete_game_quest(text, uuid) from public, anon;
grant execute on function public.get_quest_journal(text) to authenticated;
grant execute on function public.save_game_quest(text, uuid, text, text, boolean) to authenticated;
grant execute on function public.delete_game_quest(text, uuid) to authenticated;

commit;

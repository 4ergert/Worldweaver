begin;

alter table public.game_worlds
  add column campaign_finale_visible boolean not null default false;

create function public.create_default_finale_npcs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, visible, x, y)
  values (new.room_id, 'tavern', 'baba_yaga', 'Baba Jaga', false, 44, 44),
         (new.room_id, 'tavern', 'leni', 'Leni', false, 53, 38);
  return new;
end;
$$;

revoke all on function public.create_default_finale_npcs() from public, anon, authenticated;

create trigger create_default_finale_npcs
after insert on public.game_worlds
for each row execute function public.create_default_finale_npcs();

insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, visible, x, y)
select w.room_id, 'tavern', npc.npc_key, npc.display_name, false, npc.x, npc.y
from public.game_worlds w
cross join (values ('baba_yaga', 'Baba Jaga', 44, 44), ('leni', 'Leni', 53, 38))
  as npc(npc_key, display_name, x, y)
on conflict (room_id, map_id, npc_key) do nothing;

create function public.get_campaign_finale(room_code text)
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
    'text', case when w.campaign_finale_visible and w.campaign_scene = 'campaign_ending' then
      'Zurück in der Taverne schließt Mara Leni in die Arme. Leni bringt dem kranken Nachbarn die Kräuter, und Mara lädt alle zu einer warmen Mahlzeit ein. Baba Jaga schenkt der Gruppe einen Glühpilz im Glas. Das Abenteuer im Düsterwald klingt in einem ruhigen Abend aus.'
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

create function public.set_campaign_finale_visible(room_code text, target_visible boolean)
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
    raise exception 'Invalid finale visibility';
  end if;
  update public.game_worlds w
  set campaign_finale_visible = target_visible
  from public.game_rooms r
  where r.id = w.room_id and r.code = room_code and r.dm_id = auth.uid()
    and (not target_visible or w.campaign_scene = 'campaign_ending');
  if not found then
    raise exception 'Finale not active or access denied';
  end if;
end;
$$;

revoke all on function public.get_campaign_finale(text) from public, anon;
revoke all on function public.set_campaign_finale_visible(text, boolean) from public, anon;
grant execute on function public.get_campaign_finale(text) to authenticated;
grant execute on function public.set_campaign_finale_visible(text, boolean) to authenticated;

commit;

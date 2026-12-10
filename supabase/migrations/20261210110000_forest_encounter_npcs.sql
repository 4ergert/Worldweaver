begin;

create function public.create_default_forest_encounter_npcs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, x, y)
  values (new.room_id, 'forest_encounter', 'shadow_1', 'Schatten 1', 32, 42),
         (new.room_id, 'forest_encounter', 'shadow_2', 'Schatten 2', 68, 42),
         (new.room_id, 'forest_encounter', 'shadow_3', 'Schatten 3', 50, 30);
  return new;
end;
$$;

revoke all on function public.create_default_forest_encounter_npcs() from public, anon, authenticated;

create trigger create_default_forest_encounter_npcs
after insert on public.game_worlds
for each row execute function public.create_default_forest_encounter_npcs();

insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, x, y)
select w.room_id, 'forest_encounter', npc.npc_key, npc.display_name, npc.x, npc.y
from public.game_worlds w
cross join (values ('shadow_1', 'Schatten 1', 32, 42),
                   ('shadow_2', 'Schatten 2', 68, 42),
                   ('shadow_3', 'Schatten 3', 50, 30)) as npc(npc_key, display_name, x, y)
on conflict (room_id, map_id, npc_key) do nothing;

commit;

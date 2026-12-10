begin;

create or replace function public.create_default_forest_encounter_npcs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, visible, x, y)
  values (new.room_id, 'forest_encounter', 'shadow_1', 'Schatten 1', false, 32, 42),
         (new.room_id, 'forest_encounter', 'shadow_2', 'Schatten 2', false, 68, 42),
         (new.room_id, 'forest_encounter', 'shadow_3', 'Schatten 3', false, 50, 30);
  return new;
end;
$$;

update public.game_npc_tokens
set visible = false
where map_id = 'forest_encounter'
  and npc_key in ('shadow_1', 'shadow_2', 'shadow_3')
  and visible;

commit;

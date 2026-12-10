begin;

create function public.create_default_hut_npcs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, visible, x, y)
  values (new.room_id, 'hut', 'baba_yaga', 'Baba Jaga', false, 39, 42),
         (new.room_id, 'hut', 'leni', 'Leni', false, 64, 35);
  return new;
end;
$$;

revoke all on function public.create_default_hut_npcs() from public, anon, authenticated;

create trigger create_default_hut_npcs
after insert on public.game_worlds
for each row execute function public.create_default_hut_npcs();

insert into public.game_npc_tokens (room_id, map_id, npc_key, display_name, visible, x, y)
select w.room_id, 'hut', npc.npc_key, npc.display_name, false, npc.x, npc.y
from public.game_worlds w
cross join (values ('baba_yaga', 'Baba Jaga', 39, 42), ('leni', 'Leni', 64, 35))
  as npc(npc_key, display_name, x, y)
on conflict (room_id, map_id, npc_key) do nothing;

commit;

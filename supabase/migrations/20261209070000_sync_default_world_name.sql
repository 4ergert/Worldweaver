begin;

create function public.sync_default_game_world_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is distinct from old.name then
    update public.game_worlds
    set name = new.name
    where room_id = new.id
      and name in ('Spielraum', 'Neue Welt')
      and description = ''
      and start_location = 'Die kleine Taverne';
  end if;
  return new;
end;
$$;

revoke all on function public.sync_default_game_world_name() from public, anon, authenticated;

create trigger sync_default_game_world_name
after update of name on public.game_rooms
for each row
when (old.name is distinct from new.name)
execute function public.sync_default_game_world_name();

update public.game_worlds w
set name = r.name
from public.game_rooms r
where r.id = w.room_id
  and w.name in ('Spielraum', 'Neue Welt')
  and w.description = ''
  and w.start_location = 'Die kleine Taverne';

commit;

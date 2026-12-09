begin;

create function public.is_game_room_dm(target_room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.game_rooms
    where id = target_room and dm_id = auth.uid()
  );
$$;

revoke all on function public.is_game_room_dm(uuid) from public, anon;
grant execute on function public.is_game_room_dm(uuid) to authenticated;

grant select on public.game_room_members to authenticated;
create policy "DMs can read their room members"
on public.game_room_members
for select to authenticated
using (public.is_game_room_dm(room_id));

create function public.get_dm_room_id(room_code text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select id into result from public.game_rooms
  where code = room_code and dm_id = auth.uid();
  if result is null then
    raise exception 'Room not found or access denied';
  end if;
  return result;
end;
$$;

revoke all on function public.get_dm_room_id(text) from public, anon;
grant execute on function public.get_dm_room_id(text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'game_room_members'
  ) then
    alter publication supabase_realtime add table public.game_room_members;
  end if;
end;
$$;

commit;

begin;

create function public.can_access_room_presence(channel_topic text, publish_presence boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.game_rooms r
    where channel_topic = 'room-presence:' || r.code
      and (
        (not publish_presence and r.dm_id = (select auth.uid()))
        or (
          publish_presence and exists (
            select 1 from public.game_room_members m
            where m.room_id = r.id and m.user_id = (select auth.uid())
              and m.removed_at is null
          )
        )
      )
  );
$$;

revoke all on function public.can_access_room_presence(text, boolean) from public, anon;
grant execute on function public.can_access_room_presence(text, boolean) to authenticated;

create policy "DMs can receive room presence"
on realtime.messages
for select to authenticated
using (
  extension = 'presence'
  and public.can_access_room_presence((select realtime.topic()), false)
);

create policy "Players can publish room presence"
on realtime.messages
for insert to authenticated
with check (
  extension = 'presence'
  and public.can_access_room_presence((select realtime.topic()), true)
);

commit;

begin;

create or replace function public.can_access_room_presence(channel_topic text, publish_presence boolean)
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
        or exists (
          select 1 from public.game_room_members m
          where m.room_id = r.id and m.user_id = (select auth.uid())
            and m.removed_at is null
        )
      )
  );
$$;

commit;

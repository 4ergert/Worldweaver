begin;

create table public.game_map_tokens (
  room_id uuid not null,
  user_id uuid not null,
  map_id text not null check (map_id in ('tavern', 'hut')),
  display_name text not null,
  active boolean not null default true,
  x double precision not null check (x between 5 and 95),
  y double precision not null check (y between 5 and 95),
  primary key (room_id, user_id, map_id),
  foreign key (room_id, user_id)
    references public.game_room_members (room_id, user_id) on delete cascade
);

alter table public.game_map_tokens enable row level security;
revoke all on public.game_map_tokens from public, anon, authenticated;
grant select on public.game_map_tokens to authenticated;

create policy "Group members can read map tokens"
on public.game_map_tokens for select to authenticated
using (public.can_read_game_world(room_id));

create function public.sync_game_map_tokens()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_map_tokens (room_id, user_id, map_id, display_name, active, x, y)
  select new.room_id, new.user_id, maps.map_id,
    case when new.removed_at is null then new.display_name else '' end,
    new.removed_at is null,
    30 + (('x' || substr(md5(new.user_id::text), 1, 2))::bit(8)::integer % 41),
    55 + (('x' || substr(md5(new.user_id::text), 3, 2))::bit(8)::integer % 21)
  from (values ('tavern'), ('hut')) as maps(map_id)
  on conflict (room_id, user_id, map_id)
  do update set display_name = excluded.display_name, active = excluded.active;
  return new;
end;
$$;

revoke all on function public.sync_game_map_tokens() from public, anon, authenticated;

create trigger sync_game_map_tokens
after insert or update of display_name, removed_at on public.game_room_members
for each row execute function public.sync_game_map_tokens();

insert into public.game_map_tokens (room_id, user_id, map_id, display_name, active, x, y)
select m.room_id, m.user_id, maps.map_id,
  case when m.removed_at is null then m.display_name else '' end,
  m.removed_at is null,
  30 + (('x' || substr(md5(m.user_id::text), 1, 2))::bit(8)::integer % 41),
  55 + (('x' || substr(md5(m.user_id::text), 3, 2))::bit(8)::integer % 21)
from public.game_room_members m
cross join (values ('tavern'), ('hut')) as maps(map_id);

create function public.move_game_map_token(
  room_code text, target_user uuid, target_map text, target_x double precision, target_y double precision
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_map is null or target_map not in ('tavern', 'hut')
    or target_x is null or target_y is null
    or not (target_x between 5 and 95 and target_y between 5 and 95) then
    raise exception 'Invalid map position';
  end if;

  update public.game_map_tokens t
  set x = target_x, y = target_y
  from public.game_rooms r
  where r.id = t.room_id and r.code = room_code
    and t.user_id = target_user and t.map_id = target_map and t.active
    and (r.dm_id = auth.uid() or (
      t.user_id = auth.uid() and exists (
        select 1 from public.game_room_members m
        where m.room_id = r.id and m.user_id = auth.uid() and m.removed_at is null
      )
    ));
  if not found then
    raise exception 'Token not found or access denied';
  end if;
end;
$$;

revoke all on function public.move_game_map_token(text, uuid, text, double precision, double precision) from public, anon;
grant execute on function public.move_game_map_token(text, uuid, text, double precision, double precision) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_map_tokens'
  ) then
    alter publication supabase_realtime add table public.game_map_tokens;
  end if;
end;
$$;

commit;

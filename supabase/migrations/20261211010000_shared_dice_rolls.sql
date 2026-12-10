begin;

alter table public.game_worlds
  add column dice_roll_version uuid not null default gen_random_uuid();

create table public.game_latest_dice_rolls (
  room_id uuid primary key references public.game_worlds(room_id) on delete cascade,
  user_id uuid not null,
  sides integer not null check (sides in (4, 6, 8, 10, 12, 20, 100)),
  result integer not null check (result between 1 and sides),
  foreign key (room_id, user_id) references public.game_room_members(room_id, user_id) on delete cascade
);

alter table public.game_latest_dice_rolls enable row level security;
revoke all on public.game_latest_dice_rolls from public, anon, authenticated;

create function public.get_latest_dice_roll(room_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  latest jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  select r.id into target_room from public.game_rooms r
  join public.game_worlds w on w.room_id = r.id
  where r.code = room_code and public.can_read_game_world(r.id);
  if target_room is null then
    raise exception 'World not found or access denied';
  end if;
  select jsonb_build_object(
    'playerName', m.display_name, 'sides', d.sides, 'value', d.result
  ) into latest
  from public.game_latest_dice_rolls d
  join public.game_room_members m on m.room_id = d.room_id and m.user_id = d.user_id
  where d.room_id = target_room and m.removed_at is null;
  return jsonb_build_object('roomId', target_room, 'roll', latest);
end;
$$;

create function public.roll_group_die(room_code text, target_sides integer)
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
  if target_sides is null or target_sides not in (4, 6, 8, 10, 12, 20, 100) then
    raise exception 'Invalid die';
  end if;
  select r.id into target_room
  from public.game_rooms r
  join public.game_room_members m on m.room_id = r.id
  where r.code = room_code and m.user_id = auth.uid() and m.removed_at is null
  for update of m;
  if target_room is null then
    raise exception 'Active player required';
  end if;
  update public.game_worlds
  set dice_roll_version = gen_random_uuid()
  where room_id = target_room;
  if not found then
    raise exception 'World not found';
  end if;
  insert into public.game_latest_dice_rolls (room_id, user_id, sides, result)
  values (target_room, auth.uid(), target_sides, floor(pg_catalog.random() * target_sides)::integer + 1)
  on conflict (room_id) do update
  set user_id = excluded.user_id, sides = excluded.sides, result = excluded.result;
end;
$$;

create function public.refresh_dice_roll_on_member_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.removed_at is distinct from old.removed_at
    or new.display_name is distinct from old.display_name then
    update public.game_worlds w
    set dice_roll_version = gen_random_uuid()
    where w.room_id = new.room_id and exists (
      select 1 from public.game_latest_dice_rolls d
      where d.room_id = new.room_id and d.user_id = new.user_id
    );
    if new.removed_at is not null then
      delete from public.game_latest_dice_rolls d
      where d.room_id = new.room_id and d.user_id = new.user_id;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.refresh_dice_roll_on_member_change() from public, anon, authenticated;
create trigger refresh_dice_roll_on_member_change
after update of display_name, removed_at on public.game_room_members
for each row execute function public.refresh_dice_roll_on_member_change();

revoke all on function public.get_latest_dice_roll(text) from public, anon;
revoke all on function public.roll_group_die(text, integer) from public, anon;
grant execute on function public.get_latest_dice_roll(text) to authenticated;
grant execute on function public.roll_group_die(text, integer) to authenticated;

commit;

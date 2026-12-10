begin;

alter table public.game_characters
  add column private_notes text not null default '' check (char_length(private_notes) <= 5000),
  add column private_notes_version uuid not null default gen_random_uuid();

create function public.get_my_character_notes(room_code text)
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
  select jsonb_build_object('text', c.private_notes, 'version', c.private_notes_version)
  into result
  from public.game_characters c
  join public.game_room_members m on m.room_id = c.room_id and m.user_id = c.user_id
  join public.game_rooms r on r.id = c.room_id
  where r.code = room_code and c.user_id = auth.uid() and m.removed_at is null;
  if result is null then
    raise exception 'Active player character required';
  end if;
  return result;
end;
$$;

create function public.save_my_character_notes(room_code text, note_text text, expected_version uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room uuid;
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if note_text is null or char_length(note_text) > 5000 or expected_version is null then
    raise exception 'Invalid character notes';
  end if;
  select r.id into target_room
  from public.game_rooms r
  join public.game_room_members m on m.room_id = r.id
  where r.code = room_code and m.user_id = auth.uid() and m.removed_at is null
  for update of m;
  if target_room is null then
    raise exception 'Active player character required';
  end if;
  update public.game_characters c
  set private_notes = note_text, private_notes_version = gen_random_uuid()
  where c.room_id = target_room and c.user_id = auth.uid()
    and c.private_notes_version = expected_version
  returning jsonb_build_object('text', c.private_notes, 'version', c.private_notes_version)
  into result;
  if result is null then
    if exists (
      select 1 from public.game_characters c
      where c.room_id = target_room and c.user_id = auth.uid()
    ) then
      raise exception 'Character notes changed';
    end if;
    raise exception 'Active player character required';
  end if;
  return result;
end;
$$;

revoke all on function public.get_my_character_notes(text) from public, anon;
revoke all on function public.save_my_character_notes(text, text, uuid) from public, anon;
grant execute on function public.get_my_character_notes(text) to authenticated;
grant execute on function public.save_my_character_notes(text, text, uuid) to authenticated;

commit;

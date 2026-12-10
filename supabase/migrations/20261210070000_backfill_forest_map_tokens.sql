begin;

insert into public.game_map_tokens (room_id, user_id, map_id, display_name, active, x, y)
select m.room_id, m.user_id, maps.map_id,
  case when m.removed_at is null then m.display_name else '' end,
  m.removed_at is null,
  30 + (('x' || substr(md5(m.user_id::text), 1, 2))::bit(8)::integer % 41),
  55 + (('x' || substr(md5(m.user_id::text), 3, 2))::bit(8)::integer % 21)
from public.game_room_members m
cross join (values ('forest_edge'), ('forest_encounter'), ('owl_bridge')) as maps(map_id)
on conflict (room_id, user_id, map_id) do nothing;

commit;

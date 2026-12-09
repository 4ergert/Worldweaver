begin;

create function public.reserve_copilot_request(room_code text)
returns text
language sql
security definer
set search_path = ''
as $$
  select public.reserve_ai_request(auth.uid(), room_code);
$$;

revoke all on function public.reserve_copilot_request(text) from public, anon;
grant execute on function public.reserve_copilot_request(text) to authenticated;

commit;

begin;

create table public.ai_daily_requests (
  request_day date primary key,
  request_count integer not null check (request_count between 1 and 100)
);

alter table public.ai_daily_requests enable row level security;
revoke all on public.ai_daily_requests from public, anon, authenticated;

create function public.reserve_ai_request(requesting_user uuid, room_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  reserved integer;
begin
  if requesting_user is null or room_code is null
    or not exists (
      select 1
      from public.game_rooms r
      join auth.users u on u.id = r.dm_id
      where r.code = room_code
        and r.dm_id = requesting_user
        and u.is_anonymous = false
        and u.email_confirmed_at is not null
    ) then
    return 'denied';
  end if;

  insert into public.ai_daily_requests (request_day, request_count)
  values ((pg_catalog.now() at time zone 'UTC')::date, 1)
  on conflict (request_day) do update
    set request_count = public.ai_daily_requests.request_count + 1
    where public.ai_daily_requests.request_count < 100
  returning request_count into reserved;

  if reserved is null then
    return 'limit';
  end if;
  return 'ok';
end;
$$;

revoke all on function public.reserve_ai_request(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_ai_request(uuid, text) to service_role;

commit;

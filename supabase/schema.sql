-- Execute no SQL Editor do projeto Supabase. O acesso às tabelas permanece privado;
-- o aplicativo usa apenas as funções públicas abaixo.
create schema if not exists private;

create table if not exists private.gym_checkins (
  token uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  checked_out_at timestamptz
);

alter table private.gym_checkins enable row level security;
revoke all on schema private from public, anon, authenticated;
revoke all on private.gym_checkins from public, anon, authenticated;

create or replace function public.gym_availability()
returns table (occupied integer, next_exit timestamptz)
language sql
security definer
set search_path = ''
as $$
  select count(*)::integer, min(ends_at)
  from private.gym_checkins
  where checked_out_at is null and ends_at > now();
$$;

create or replace function public.gym_check_out(checkin_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.gym_checkins
  set checked_out_at = pg_catalog.clock_timestamp()
  where token = checkin_token and checked_out_at is null and ends_at > pg_catalog.clock_timestamp();
  return found;
end;
$$;

revoke all on function public.gym_availability() from public;
revoke all on function public.gym_check_out(uuid) from public;
grant execute on function public.gym_availability() to anon, authenticated;
grant execute on function public.gym_check_out(uuid) to anon, authenticated;

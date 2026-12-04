-- Apply after schema.sql. Existing check-ins remain valid for check-out.
create extension if not exists pg_cron;

create table if not exists private.gym_qr_secret (
  singleton boolean primary key default true check (singleton),
  code_hash bytea not null
);
alter table private.gym_qr_secret enable row level security;
revoke all on private.gym_qr_secret from public, anon, authenticated;

create or replace function private.rotate_gym_qr_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_code text;
begin
  perform pg_catalog.pg_advisory_xact_lock(72617401);
  new_code := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
  insert into private.gym_qr_secret (singleton, code_hash)
  values (true, pg_catalog.sha256(pg_catalog.convert_to(new_code, 'UTF8')))
  on conflict (singleton) do update set code_hash = excluded.code_hash;
  return new_code;
end;
$$;
revoke all on function private.rotate_gym_qr_code() from public, anon, authenticated;

create or replace function public.gym_check_in(duration_minutes integer, access_code text)
returns table (checkin_token uuid, ends_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_token uuid;
  new_end timestamptz;
begin
  if duration_minutes is null or duration_minutes not in (30, 60, 90, 120, 180, 240) then
    raise exception 'Duração inválida.' using hint = 'gym_duration_invalid';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(72617401);
  if access_code is null or access_code !~ '^[0-9a-f]{64}$' or not exists (
    select 1 from private.gym_qr_secret s
    where s.singleton and s.code_hash = pg_catalog.sha256(pg_catalog.convert_to(access_code, 'UTF8'))
  ) then
    raise exception 'Código de acesso inválido.' using hint = 'gym_access_invalid';
  end if;

  if (select count(*) from private.gym_checkins c
      where c.checked_out_at is null and c.ends_at > pg_catalog.clock_timestamp()) >= 4 then
    raise exception 'A academia está lotada.' using hint = 'gym_full';
  end if;

  new_end := pg_catalog.clock_timestamp() + pg_catalog.make_interval(mins => duration_minutes);
  insert into private.gym_checkins (ends_at) values (new_end)
  returning token into new_token;
  return query select new_token, new_end;
end;
$$;
revoke all on function public.gym_check_in(integer, text) from public, anon, authenticated;
grant execute on function public.gym_check_in(integer, text) to anon, authenticated;
drop function if exists public.gym_check_in(integer);
notify pgrst, 'reload schema';

select cron.schedule(
  'gym-checkin-retention',
  '15 3 * * *',
  $job$delete from private.gym_checkins where ends_at < pg_catalog.now() - interval '90 days'$job$
);

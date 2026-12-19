-- Phase G1: free test with a spending cap (docs/PLANO-TESTE-GRATIS.md). Generic usage counters,
-- all-or-nothing reservations and the invite table. Not rate_limits: that table deletes old windows
-- on every hit, which would delete the day's counters.
--
-- usage_counters: one row per (key, period). key is "<scope>:<HMAC of the subject>" (never the
-- raw person id or IP), period is a label such as "d:2026-12-19". period_end is when it renews;
-- rows that ended over 35 days ago are deleted on every reservation, the current period never is.
create table if not exists usage_counters (
  key text not null,
  period text not null,
  period_end timestamptz not null,
  used bigint not null default 0 check (used >= 0),
  primary key (key, period)
);

create index if not exists usage_counters_period_end_idx on usage_counters (period_end);

-- usage_reservations: one row per reservation. status: open (still counting), settled (money swapped
-- for the real cost) or released (undone). An open one that is never closed keeps counting.
create table if not exists usage_reservations (
  id text primary key,
  created_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'settled', 'released')),
  actual_micros bigint check (actual_micros >= 0)
);

create index if not exists usage_reservations_created_idx on usage_reservations (created_at);

-- usage_reservation_items: what each reservation added to each counter, so settle and release can undo it.
create table if not exists usage_reservation_items (
  reservation_id text not null references usage_reservations (id) on delete cascade,
  key text not null,
  period text not null,
  amount bigint not null check (amount >= 0),
  money boolean not null,
  primary key (reservation_id, key, period)
);

-- invites: only the structure now (creating and managing them is G4). The code is stored as a hash.
create table if not exists invites (
  id text primary key,
  code_hash text not null unique,
  group_name text not null,
  expires_at timestamptz not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

-- Why functions: Neon runs one statement per HTTP call, with no transaction across calls, and in READ
-- COMMITTED a single statement keeps reading the snapshot taken BEFORE it waited for a lock, so a CTE
-- with a lock would count stale data. Inside a (volatile) plpgsql function every statement takes a NEW
-- snapshot: the function first takes pg_advisory_xact_lock (one lock, held until the call's implicit
-- transaction ends) and only then reads and adds, so concurrent reservations queue and each one sees
-- the use committed by the previous one. One lock for the whole free tier is fine at this traffic.
--
-- Why the leading ";" below: splitStatements (lib/infra/db/migrate.ts) cuts at every ";" ending a line,
-- which would break a function body in pieces. So no body line ends with ";": each statement's
-- terminator goes at the START of the next line. Only the closing "$fn$;" ends a line.
create or replace function usage_reserve(p_id text, p_counters jsonb, p_now timestamptz)
returns jsonb
language plpgsql
as $fn$
declare v_blocked int
; begin
  perform pg_advisory_xact_lock(7351005)
  ; delete from usage_counters where period_end < p_now - interval '35 days'
  ; delete from usage_reservations where created_at < p_now - interval '35 days'
  ; select min(c.idx) into v_blocked
    from jsonb_to_recordset(p_counters) as c(idx int, key text, period text, lim bigint, amount bigint)
    left join usage_counters u on u.key = c.key and u.period = c.period
    where coalesce(u.used, 0) + c.amount > c.lim
  ; if v_blocked is not null then
      return jsonb_build_object('ok', false, 'blocked', v_blocked)
  ; end if
  ; insert into usage_reservations (id, created_at) values (p_id, p_now)
  ; insert into usage_reservation_items (reservation_id, key, period, amount, money)
    select p_id, c.key, c.period, c.amount, c.money
    from jsonb_to_recordset(p_counters) as c(key text, period text, amount bigint, money boolean)
  ; insert into usage_counters (key, period, period_end, used)
    select c.key, c.period, c.period_end, c.amount
    from jsonb_to_recordset(p_counters) as c(key text, period text, period_end timestamptz, amount bigint)
    on conflict (key, period) do update set used = usage_counters.used + excluded.used
  ; return jsonb_build_object('ok', true, 'used', (
      select jsonb_agg(u.used order by c.idx)
      from jsonb_to_recordset(p_counters) as c(idx int, key text, period text)
      join usage_counters u on u.key = c.key and u.period = c.period
    ))
; end
$fn$;

create or replace function usage_settle(p_id text, p_actual bigint)
returns boolean
language plpgsql
as $fn$
begin
  perform pg_advisory_xact_lock(7351005)
  ; update usage_reservations set status = 'settled', actual_micros = p_actual where id = p_id and status = 'open'
  ; if not found then
      return false
  ; end if
  ; update usage_counters u set used = greatest(0, u.used - i.amount + p_actual)
    from usage_reservation_items i
    where i.reservation_id = p_id and i.money and u.key = i.key and u.period = i.period
  ; return true
; end
$fn$;

create or replace function usage_release(p_id text)
returns boolean
language plpgsql
as $fn$
begin
  perform pg_advisory_xact_lock(7351005)
  ; update usage_reservations set status = 'released' where id = p_id and status = 'open'
  ; if not found then
      return false
  ; end if
  ; update usage_counters u set used = greatest(0, u.used - i.amount)
    from usage_reservation_items i
    where i.reservation_id = p_id and u.key = i.key and u.period = i.period
  ; return true
; end
$fn$;

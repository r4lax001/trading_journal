-- Apply once in Supabase SQL Editor or via the Supabase migration workflow.
begin;

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  symbol text not null check (length(symbol) between 1 and 32 and symbol ~ '^[A-Z0-9][A-Z0-9._:/-]*$'),
  side text not null check (side in ('long', 'short')),
  opened_at timestamptz not null check (isfinite(opened_at)),
  closed_at timestamptz not null check (isfinite(closed_at) and closed_at >= opened_at),
  entry_price double precision not null check (entry_price > 0 and entry_price <= 1000000000),
  exit_price double precision not null check (exit_price > 0 and exit_price <= 1000000000),
  quantity double precision not null check (quantity > 0 and quantity <= 1000000000),
  quantity_unit text not null check (quantity_unit in ('units', 'lots', 'contracts')),
  currency text not null check (currency in ('USD', 'THB', 'EUR', 'GBP')),
  gross_pnl_cents integer not null check (gross_pnl_cents between -1000000000 and 1000000000),
  fees_cents integer not null default 0 check (fees_cents between 0 and 1000000000),
  net_pnl_cents integer generated always as (gross_pnl_cents - fees_cents) stored,
  strategy text not null default '' check (length(strategy) <= 100),
  notes text not null default '' check (length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index trades_owner_closed_idx on public.trades(user_id, closed_at desc, id desc);
create index trades_owner_currency_closed_idx on public.trades(user_id, currency, closed_at);
alter table public.trades enable row level security;
alter table public.trades force row level security;

create policy trades_select_own on public.trades for select to authenticated using ((select auth.uid()) = user_id);
create policy trades_insert_own on public.trades for insert to authenticated with check ((select auth.uid()) = user_id);
create policy trades_update_own on public.trades for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy trades_delete_own on public.trades for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.trades from public, anon, authenticated;
grant select, delete on public.trades to authenticated;
grant insert (user_id, symbol, side, opened_at, closed_at, entry_price, exit_price, quantity, quantity_unit, currency, gross_pnl_cents, fees_cents, strategy, notes) on public.trades to authenticated;
grant update (symbol, side, opened_at, closed_at, entry_price, exit_price, quantity, quantity_unit, currency, gross_pnl_cents, fees_cents, strategy, notes) on public.trades to authenticated;

create function public.touch_trade_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = clock_timestamp();
  return new;
end;
$$;
revoke all on function public.touch_trade_updated_at() from public;
create trigger trades_updated_at before update on public.trades for each row execute function public.touch_trade_updated_at();

create function public.journal_report(p_from date, p_to date, p_currency text default 'USD', p_timezone text default 'Asia/Bangkok')
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
    or p_to < p_from or p_to - p_from > 365
    or p_currency is null or p_currency not in ('USD', 'THB', 'EUR', 'GBP')
    or p_timezone is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone)
  then raise exception 'Invalid report parameters' using errcode = '22023'; end if;

  with filtered as (
    select id, closed_at, net_pnl_cents, fees_cents,
      (closed_at at time zone p_timezone)::date as day
    from public.trades
    where user_id = (select auth.uid()) and currency = p_currency
      and closed_at >= (p_from::timestamp at time zone p_timezone)
      and closed_at < ((p_to + 1)::timestamp at time zone p_timezone)
  ), totals as (
    select count(*) as total_trades,
      count(*) filter (where net_pnl_cents > 0) as wins,
      count(*) filter (where net_pnl_cents < 0) as losses,
      count(*) filter (where net_pnl_cents = 0) as breakeven,
      coalesce(sum(net_pnl_cents), 0) as net,
      coalesce(sum(fees_cents), 0) as fees,
      coalesce(sum(net_pnl_cents) filter (where net_pnl_cents > 0), 0) as profit,
      -coalesce(sum(net_pnl_cents) filter (where net_pnl_cents < 0), 0) as loss
    from filtered
  ), daily as (
    select p_from + day_offset as day, count(f.id) as trade_count,
      coalesce(sum(f.net_pnl_cents), 0) as net
    from pg_catalog.generate_series(0, p_to - p_from) as day_offset
    left join filtered f on f.day = p_from + day_offset
    group by p_from + day_offset
  ), curve as (
    select day, trade_count, net, sum(net) over (order by day) as cumulative from daily
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'currency', p_currency, 'timezone', p_timezone,
    'summary', jsonb_build_object(
      'total_trades', t.total_trades, 'wins', t.wins, 'losses', t.losses, 'breakeven', t.breakeven,
      'net_pnl_cents', t.net::text, 'fees_cents', t.fees::text,
      'win_rate', case when t.total_trades = 0 then 0 else round(t.wins * 100.0 / t.total_trades, 2) end,
      'profit_factor', case when t.loss = 0 then null else round(t.profit::numeric / t.loss, 4) end
    ),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object(
      'date', day, 'trade_count', trade_count, 'net_pnl_cents', net::text,
      'cumulative_pnl_cents', cumulative::text
    ) order by day), '[]'::jsonb) from curve)
  ) into result from totals t;
  return result;
end;
$$;
revoke all on function public.journal_report(date, date, text, text) from public, anon;
grant execute on function public.journal_report(date, date, text, text) to authenticated;
commit;

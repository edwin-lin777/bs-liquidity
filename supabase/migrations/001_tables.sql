-- Intake tables. The levels table comes later, with the maths.

create table markets (
  symbol             text primary key,
  name               text not null,
  market_group       text not null,  -- "group" is a reserved word in SQL
  yahoo_ticker       text not null,
  tradingview_symbol text not null,
  unit               text not null,
  decimals           smallint not null
);

create table candles (
  market    text not null references markets (symbol),
  timeframe text not null check (timeframe in ('15m', '1h', '4h', '1d')),
  time      timestamptz not null,  -- when the candle opened, UTC
  open      double precision not null,
  high      double precision not null,
  low       double precision not null,
  close     double precision not null,
  primary key (market, timeframe, time)
);

create table market_status (
  market           text primary key references markets (symbol),
  last_price       double precision,
  atr_1h           double precision,  -- empty until the maths is built
  tolerance        double precision,  -- the ±, empty until the maths is built
  last_good_update timestamptz,
  stale            boolean not null default false
);

create table runs (
  id             bigint generated always as identity primary key,
  started        timestamptz not null default now(),
  finished       timestamptz,
  status         text not null default 'running'
                 check (status in ('running', 'ok', 'partial', 'failed')),
  markets_worked text[] not null default '{}',
  markets_failed text[] not null default '{}'
);

-- Lock every table, then open only what the board needs to read.
alter table markets       enable row level security;
alter table candles       enable row level security;
alter table market_status enable row level security;
alter table runs          enable row level security;

create policy "anyone can read" on markets       for select using (true);
create policy "anyone can read" on candles       for select using (true);
create policy "anyone can read" on market_status for select using (true);

-- anon = a visitor, authenticated = a logged-in user, service_role = our script.
revoke all on markets, candles, market_status, runs from anon, authenticated;
grant select on markets, candles, market_status to anon, authenticated;
grant select, insert, update, delete
  on markets, candles, market_status, runs to service_role;

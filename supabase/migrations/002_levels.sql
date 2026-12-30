-- The levels the maths finds. Supabase already has all of this, made on
-- 2026-12-28, so do not run this file there. It is for building a new database.

-- What one unit is worth in price: one pip, one handle, one tick.
alter table markets add column unit_size double precision;

create table levels (
  market          text not null references markets (symbol),
  timeframe       text not null check (timeframe in ('15m', '1h', '4h', '1d')),
  side            text not null check (side in ('high', 'low')),
  first_touch     timestamptz not null,  -- when the first touch's candle opened, UTC
  last_touch      timestamptz not null,
  price           double precision not null,  -- the highest high, or the lowest low
  touches         smallint not null,
  touch_points    jsonb not null,  -- every touch, oldest first: [{"time": ..., "price": ...}]
  spread          double precision not null,  -- furthest touch from the level, as a price distance
  tolerance       double precision not null,  -- the ± used, as a price distance
  state           text not null
                  check (state in ('untouched', 'tapped', 'swept', 'broken')),
  score           smallint not null,
  score_touches   smallint not null,
  score_tightness smallint not null,
  score_timeframe smallint not null,
  score_rejection smallint not null,
  active          boolean not null default true,
  updated         timestamptz not null default now(),
  primary key (market, timeframe, side, first_touch)
);

alter table levels enable row level security;

create policy "anyone can read" on levels for select using (true);

revoke all on levels from anon, authenticated;
grant select on levels to anon, authenticated;
grant select, insert, update, delete on levels to service_role;

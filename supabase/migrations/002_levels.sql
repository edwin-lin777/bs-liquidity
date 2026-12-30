-- The levels table, plus the unit size the board needs to show distances.

alter table markets add column unit_size double precision;  -- price of one pip or handle

create table levels (
  market          text not null references markets (symbol),
  timeframe       text not null check (timeframe in ('15m', '1h', '4h', '1d')),
  side            text not null check (side in ('high', 'low')),
  first_touch     timestamptz not null,
  last_touch      timestamptz not null,
  price           double precision not null,
  touches         smallint not null,
  touch_points    jsonb not null,             -- every touch: [{"time": ..., "price": ...}]
  spread          double precision not null,  -- highest touch minus lowest touch
  tolerance       double precision not null,  -- the ± used, as a price distance
  state           text not null check (state in ('untouched', 'tapped', 'swept', 'broken')),
  score           smallint not null,
  score_touches   smallint not null,
  score_tightness smallint not null,
  score_timeframe smallint not null,
  score_rejection smallint not null,
  active          boolean not null default true,  -- false once a scan no longer finds it
  updated         timestamptz not null default now(),
  primary key (market, timeframe, side, first_touch)
);

alter table levels enable row level security;
create policy "anyone can read" on levels for select using (true);

revoke all on levels from anon, authenticated;
grant select on levels to anon, authenticated;
grant select, insert, update, delete on levels to service_role;

-- Allow weekly candles and weekly levels. Both tables only accepted
-- 15m, 1h, 4h and 1d until now.

alter table candles drop constraint candles_timeframe_check;
alter table candles add constraint candles_timeframe_check
  check (timeframe in ('15m', '1h', '4h', '1d', '1w'));

alter table levels drop constraint levels_timeframe_check;
alter table levels add constraint levels_timeframe_check
  check (timeframe in ('15m', '1h', '4h', '1d', '1w'));

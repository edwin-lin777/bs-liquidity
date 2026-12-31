import pandas as pd
import pytest

from scan import (
    ATR_LENGTH,
    MIN_BARS_BETWEEN_TOUCHES,
    PIVOT_BARS,
    SCORE_WEIGHTS,
    TOLERANCE_MULTIPLIER,
    auto_tolerance,
    compute_atr,
    find_levels,
    find_pivots,
    group_levels,
    level_state,
    round_half_up,
    score_level,
)


def make_candles(highs, lows=None, closes=None):
    """Build a small candle table from a list of highs. Lows sit 1 below unless given."""
    if lows is None:
        lows = [high - 1 for high in highs]
    if closes is None:
        closes = highs
    times = pd.date_range("2026-01-05", periods=len(highs), freq="15min", tz="UTC", name="time")
    return pd.DataFrame({"open": lows, "high": highs, "low": lows, "close": closes}, index=times)


def candles_with_ranges(ranges):
    """Candles whose true range is exactly each number given, with no jumps between them."""
    return make_candles([10 + r for r in ranges], [10] * len(ranges), [11] * len(ranges))


def prices(pivots, side):
    return pivots[pivots["side"] == side]["price"].tolist()


def test_setting_is_two_bars():
    assert PIVOT_BARS == 2


def test_one_clear_peak():
    candles = make_candles([10, 11, 15, 12, 11])
    pivots = find_pivots(candles)
    assert len(pivots) == 1
    assert pivots.iloc[0]["time"] == candles.index[2]
    assert pivots.iloc[0]["side"] == "high"
    assert pivots.iloc[0]["price"] == 15


def test_one_clear_valley():
    lows = [10, 9, 5, 8, 9]
    candles = make_candles([low + 1 for low in lows], lows)
    pivots = find_pivots(candles)
    assert len(pivots) == 1
    assert pivots.iloc[0]["time"] == candles.index[2]
    assert pivots.iloc[0]["side"] == "low"
    assert pivots.iloc[0]["price"] == 5


def test_peak_too_close_to_the_end_is_not_a_pivot_yet():
    pivots = find_pivots(make_candles([10, 11, 12, 15, 13]))
    assert pivots.empty


def test_peak_too_close_to_the_start_is_not_a_pivot():
    pivots = find_pivots(make_candles([13, 15, 12, 11, 10]))
    assert pivots.empty


def test_flat_top_counts_once_on_the_first_candle():
    candles = make_candles([10, 11, 15, 15, 12, 11])
    pivots = find_pivots(candles)
    assert prices(pivots, "high") == [15]
    assert pivots.iloc[0]["time"] == candles.index[2]


def test_higher_candle_nearby_blocks_the_pivot():
    pivots = find_pivots(make_candles([10, 11, 15, 12, 16, 12, 11]))
    assert prices(pivots, "high") == [16]


def test_staircase_up_has_no_pivots():
    pivots = find_pivots(make_candles([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]))
    assert pivots.empty


def test_two_bars_finds_a_pivot_that_three_bars_misses():
    candles = make_candles([9, 10, 11, 15, 12, 11, 16, 17, 18])
    assert prices(find_pivots(candles, bars=2), "high") == [15]
    assert prices(find_pivots(candles, bars=3), "high") == []


def test_one_candle_can_be_a_high_and_a_low():
    candles = make_candles([10, 10, 20, 10, 10], [5, 5, 1, 5, 5])
    pivots = find_pivots(candles)
    assert prices(pivots, "high") == [20]
    assert prices(pivots, "low") == [1]
    assert pivots["time"].tolist() == [candles.index[2], candles.index[2]]


def test_too_few_candles_gives_an_empty_table():
    for candles in (make_candles([]), make_candles([10, 15, 10, 9])):
        pivots = find_pivots(candles)
        assert pivots.empty
        assert list(pivots.columns) == ["time", "side", "price"]


def test_atr_setting_is_fourteen():
    assert ATR_LENGTH == 14


def test_atr_of_identical_candles_is_their_range():
    atr = compute_atr(candles_with_ranges([2] * 30))
    assert atr.tolist() == [2] * 30


def test_true_range_counts_a_jump_up():
    # Last close 9, then a candle from 13 to 15: the move is 15 - 9 = 6, not 2.
    candles = make_candles([10, 15], [8, 13], [9, 14])
    assert compute_atr(candles, length=3).tolist() == [2, (2 + 6) / 2]


def test_true_range_counts_a_jump_down():
    # Last close 9, then a candle from 3 to 5: the move is 9 - 3 = 6, not 2.
    candles = make_candles([10, 5], [8, 3], [9, 4])
    assert compute_atr(candles, length=3).tolist() == [2, (2 + 6) / 2]


def test_first_candle_uses_high_minus_low():
    assert compute_atr(candles_with_ranges([7])).tolist() == [7]


def test_plain_average_while_there_are_too_few_candles():
    atr = compute_atr(candles_with_ranges([2, 4, 6]), length=5)
    assert atr.tolist() == [2, 3, 4]


def test_smoothing_after_enough_candles():
    # Plain average of 2, 4, 6 is 4. Then (4 * 2 + 8) / 3.
    atr = compute_atr(candles_with_ranges([2, 4, 6, 8]), length=3)
    assert atr.tolist() == pytest.approx([2, 3, 4, 16 / 3])


def test_one_huge_candle_fades_slowly():
    atr = compute_atr(candles_with_ranges([2] * 20 + [50] + [2] * 5)).tolist()
    assert atr[19] == 2
    assert atr[20] > 5
    after = atr[20:]
    assert all(later < earlier for earlier, later in zip(after, after[1:]))
    assert after[-1] > 2


def test_atr_has_one_value_per_candle():
    candles = candles_with_ranges([2, 4, 6, 8, 3, 5])
    atr = compute_atr(candles, length=3)
    assert atr.index.equals(candles.index)
    assert not atr.isna().any()


def test_atr_of_no_candles_is_empty():
    assert compute_atr(make_candles([])).empty


# ---------- auto_tolerance ----------

def test_tolerance_setting_is_point_two():
    assert TOLERANCE_MULTIPLIER == 0.2


def test_round_half_up():
    assert [round_half_up(n) for n in (2.4, 2.5, 3.5, 7)] == [2, 3, 4, 7]


def test_tolerance_of_twenty_units_or_more_rounds_to_five():
    # NQ 1H: 0.2 x 108.94 = 21.8 handles
    assert auto_tolerance(108.94, 1) == 20


def test_tolerance_between_five_and_twenty_rounds_to_whole_units():
    # NQ 15m: 0.2 x 51.2 = 10.2 handles
    assert auto_tolerance(51.2, 1) == 10


def test_tolerance_under_five_rounds_to_half_units():
    # ES 1H: 0.2 x 15.471 = 3.1 handles
    assert auto_tolerance(15.471, 1) == 3
    # 0.2 x 11.5 = 2.3 handles
    assert auto_tolerance(11.5, 1) == 2.5


def test_tolerance_is_never_under_one_unit():
    assert auto_tolerance(0.5, 1) == 1


def test_tolerance_in_pips():
    # EURUSD 1H: 0.2 x 10.175 pips = 2.0 pips
    assert auto_tolerance(0.0010175, 0.0001) == pytest.approx(0.0002)
    # USDJPY 1H: 0.2 x 17.262 pips = 3.5 pips
    assert auto_tolerance(0.17262, 0.01) == pytest.approx(0.035)


def test_tolerance_with_another_multiplier():
    # 0.4 x 108.94 = 43.6 handles
    assert auto_tolerance(108.94, 1, multiplier=0.4) == 45


# ---------- group_levels ----------

def levels_on(levels, side):
    return [level for level in levels if level["side"] == side]


def pivot_table(candles, rows):
    """Hand-made pivots: (candle number, side, price)."""
    return pd.DataFrame(
        [{"time": candles.index[i], "side": side, "price": price} for i, side, price in rows],
        columns=["time", "side", "price"],
    )


def swing_highs(peaks, apart=6):
    """Highs with a peak at each price given, 'apart' candles between peaks and a dip between.

    apart can be one number or a list with the gap after each peak. The first peak is candle 2.
    """
    gaps = apart if isinstance(apart, list) else [apart] * (len(peaks) - 1)
    highs = [10, 12]
    for number, peak in enumerate(peaks):
        highs.append(peak)
        if number < len(gaps):
            dip = gaps[number] - 1
            highs += [12 - min(j, dip - 1 - j) for j in range(dip)]
    return highs + [12, 10]


def high_levels(peaks, tolerance, apart=6):
    candles = make_candles(swing_highs(peaks, apart))
    return candles, levels_on(group_levels(find_pivots(candles), candles, tolerance), "high")


def low_levels(valleys, tolerance, apart=6):
    lows = [30 - high for high in swing_highs([30 - valley for valley in valleys], apart)]
    candles = make_candles([low + 1 for low in lows], lows)
    return candles, levels_on(group_levels(find_pivots(candles), candles, tolerance), "low")


def test_spacing_setting_is_four_candles():
    assert MIN_BARS_BETWEEN_TOUCHES == 4


def test_two_equal_highs_make_one_level():
    candles, levels = high_levels([20, 20], tolerance=1)
    assert len(levels) == 1
    level = levels[0]
    assert level["price"] == 20
    assert level["spread"] == 0
    assert level["touch_times"] == [candles.index[2], candles.index[8]]
    assert level["touch_prices"] == [20, 20]


def test_highs_within_tolerance_use_the_higher_price():
    candles, levels = high_levels([20, 19.6], tolerance=0.5)
    assert levels[0]["price"] == 20
    assert levels[0]["touch_prices"] == [20, 19.6]
    assert levels[0]["spread"] == pytest.approx(0.4)


def test_highs_further_apart_than_tolerance_are_not_a_level():
    candles, levels = high_levels([20, 19.6], tolerance=0.3)
    assert levels == []


def test_highs_exactly_the_tolerance_apart_count():
    candles, levels = high_levels([20, 19.5], tolerance=0.5)
    assert len(levels) == 1


def test_highs_with_two_candles_between_are_one_touch_not_a_level():
    candles, levels = high_levels([20, 20], tolerance=1, apart=3)
    assert levels == []


def test_highs_with_three_candles_between_are_a_level():
    candles, levels = high_levels([20, 20], tolerance=1, apart=4)
    assert len(levels) == 1
    assert levels[0]["touch_times"] == [candles.index[2], candles.index[6]]


def test_a_close_second_high_that_is_higher_replaces_the_first():
    # 20, then 20.3 only 3 candles later (same swing), then 20.3 again 6 candles on.
    candles, levels = high_levels([20, 20.3, 20.3], tolerance=0.5, apart=[3, 6])
    assert len(levels) == 1
    assert levels[0]["touch_times"] == [candles.index[5], candles.index[11]]
    assert levels[0]["touch_prices"] == [20.3, 20.3]
    assert levels[0]["spread"] == 0


def test_a_close_second_high_that_is_lower_is_ignored():
    candles, levels = high_levels([20, 19.8, 20], tolerance=0.5, apart=[3, 6])
    assert len(levels) == 1
    assert levels[0]["touch_times"] == [candles.index[2], candles.index[11]]
    assert levels[0]["touch_prices"] == [20, 20]
    assert levels[0]["spread"] == 0


def test_hand_made_pivots_two_candles_apart_are_one_touch():
    candles = make_candles([10, 12, 20, 15, 20, 12, 10])
    pivots = pivot_table(candles, [(2, "high", 20), (4, "high", 20)])
    assert group_levels(pivots, candles, tolerance=1) == []


def test_price_beyond_the_level_between_touches_blocks_it():
    # 20, then a push to 25, then 20 again: the two 20s are not equal highs.
    candles, levels = high_levels([20, 25, 20], tolerance=1)
    assert levels == []


def test_three_equal_highs_are_one_level_with_three_touches():
    candles, levels = high_levels([20, 20, 20], tolerance=1)
    assert len(levels) == 1
    assert len(levels[0]["touch_times"]) == 3


def test_a_pivot_joins_the_nearest_level():
    # 20.8 is within reach of both 21.5 and 20. It is nearer 21.5.
    candles, levels = high_levels([21.5, 20, 20.8], tolerance=1.2)
    assert len(levels) == 1
    assert levels[0]["price"] == 21.5
    assert levels[0]["touch_prices"] == [21.5, 20.8]


def test_two_equal_lows_make_one_level():
    candles, levels = low_levels([10, 10], tolerance=1)
    assert len(levels) == 1
    assert levels[0]["price"] == 10
    assert levels[0]["touch_times"] == [candles.index[2], candles.index[8]]


def test_lows_within_tolerance_use_the_lower_price():
    candles, levels = low_levels([10, 10.4], tolerance=0.5)
    assert levels[0]["price"] == 10
    assert levels[0]["spread"] == pytest.approx(0.4)


def test_lows_with_two_candles_between_are_one_touch():
    candles, levels = low_levels([10, 10], tolerance=1, apart=3)
    assert levels == []


def test_no_pivots_or_one_pivot_gives_no_levels():
    candles = make_candles([10, 12, 20, 12, 10])
    assert group_levels(pivot_table(candles, []), candles, tolerance=1) == []
    assert group_levels(find_pivots(candles), candles, tolerance=1) == []


# ---------- level_state ----------

def state_after(side, after, between=None, tolerance=5):
    """A level at 100 touched on candles 0 and 3, then the candles given as (high, low, close)."""
    if side == "high":
        touch, quiet = (100, 95, 96), (96, 91, 92)
    else:
        touch, quiet = (105, 100, 104), (109, 104, 108)
    rows = [touch, between or quiet, quiet, touch] + after
    candles = make_candles([r[0] for r in rows], [r[1] for r in rows], [r[2] for r in rows])
    level = {"side": side, "price": 100, "spread": 0,
             "touch_times": [candles.index[0], candles.index[3]], "touch_prices": [100, 100]}
    return level_state(level, candles, tolerance)


def test_untouched_when_price_stays_away():
    assert state_after("high", [(90, 85, 86), (88, 84, 85)]) == "untouched"


def test_untouched_while_price_has_not_left_yet():
    assert state_after("high", [(98, 94, 96), (99, 95, 97)]) == "untouched"


def test_untouched_with_no_candles_after_the_last_touch():
    assert state_after("high", []) == "untouched"


def test_tapped_when_price_leaves_and_comes_back_inside_the_band():
    assert state_after("high", [(90, 85, 86), (97, 90, 96)]) == "tapped"


def test_tapped_when_price_comes_back_to_exactly_the_level():
    assert state_after("high", [(90, 85, 86), (100, 95, 97)]) == "tapped"


def test_swept_when_a_wick_passes_and_closes_back():
    assert state_after("high", [(90, 85, 86), (101, 95, 99)]) == "swept"
    assert state_after("high", [(101, 96, 99)]) == "swept"


def test_a_close_exactly_on_the_level_is_swept_not_broken():
    assert state_after("high", [(101, 96, 100)]) == "swept"


def test_broken_when_a_candle_closes_beyond():
    assert state_after("high", [(103, 98, 102)]) == "broken"


def test_swept_first_then_broken_later_is_broken():
    assert state_after("high", [(101, 96, 99), (99, 95, 96), (104, 99, 103)]) == "broken"


def test_tapped_then_swept_is_swept():
    assert state_after("high", [(90, 85, 86), (97, 90, 96), (101, 96, 99)]) == "swept"


def test_only_candles_after_the_last_touch_count():
    assert state_after("high", [], between=(120, 110, 118)) == "untouched"


def test_states_for_equal_lows():
    assert state_after("low", [(115, 110, 112)]) == "untouched"
    assert state_after("low", [(115, 110, 112), (108, 103, 107)]) == "tapped"
    assert state_after("low", [(104, 99, 101)]) == "swept"
    assert state_after("low", [(101, 97, 98)]) == "broken"


# ---------- score_level ----------

def score_for(touch_prices, pullbacks, side="high", timeframe="1h", tolerance=1.0, atrs=None, apart=4):
    """Score a level whose touches sit 'apart' candles apart, with a given pullback between each pair.

    pullbacks: the furthest price reached between touches (a low for highs, a high for lows).
    """
    highs, lows = [], []
    for number, touch in enumerate(touch_prices):
        if side == "high":
            highs.append(touch)
            lows.append(touch - 1)
        else:
            lows.append(touch)
            highs.append(touch + 1)
        if number < len(pullbacks):
            if side == "high":
                highs += [pullbacks[number] + 1] * (apart - 1)
                lows += [pullbacks[number]] * (apart - 1)
            else:
                lows += [pullbacks[number] - 1] * (apart - 1)
                highs += [pullbacks[number]] * (apart - 1)
    candles = make_candles(highs, lows)
    touch_times = [candles.index[apart * n] for n in range(len(touch_prices))]
    price = max(touch_prices) if side == "high" else min(touch_prices)
    level = {"side": side, "price": price, "spread": max(touch_prices) - min(touch_prices),
             "touch_times": touch_times, "touch_prices": touch_prices}
    atr = pd.Series(atrs or [2.0] * len(candles), index=candles.index)
    return score_level(level, candles, atr, tolerance, timeframe)


def test_score_weights_add_up_to_a_hundred_percent():
    assert sum(SCORE_WEIGHTS.values()) == 100


def test_clear_swings_counts_most():
    assert max(SCORE_WEIGHTS, key=SCORE_WEIGHTS.get) == "rejection"
    assert SCORE_WEIGHTS == {"touches": 30, "tightness": 15, "timeframe": 20, "rejection": 35}


def test_a_total_ending_in_exactly_half_rounds_up():
    # Parts 45, 32, 40, 92 come to exactly 58.5. Decimal weights used to give 58.
    result = score_for([100, 99.32], [89.92], apart=30)
    assert [result[part] for part in ("touches", "tightness", "timeframe", "rejection")] == [45, 32, 40, 92]
    assert result["score"] == 59


def test_touch_points():
    points = [score_for([100] * n, [95] * (n - 1))["touches"] for n in (2, 3, 4, 5, 7)]
    assert points == [45, 72, 88, 100, 100]


def test_tightness_points():
    assert score_for([100, 100], [95])["tightness"] == 100
    assert score_for([100, 99.57], [95])["tightness"] == 57
    assert score_for([100, 99], [95])["tightness"] == 0


def test_timeframe_points():
    timeframes = ("15m", "1h", "4h", "1d", "1w")
    points = [score_for([100, 100], [95], timeframe=tf)["timeframe"] for tf in timeframes]
    assert points == [20, 40, 60, 80, 100]


# Clear swings. ATR is 2 in these tests, so a pullback of 12 is 6 ATRs.

def test_a_big_slow_swing_gets_full_marks():
    assert score_for([100, 100], [88], apart=30)["rejection"] == 100
    assert score_for([100, 100], [70], apart=60)["rejection"] == 100


def test_a_big_swing_that_came_straight_back_gets_about_half():
    # Full marks for the 6 ATR pullback, 4 of 30 candles for the time away.
    assert score_for([100, 100], [88], apart=4)["rejection"] == 57


def test_a_long_wait_with_no_real_pullback_gets_half():
    assert score_for([100, 100], [100], apart=30)["rejection"] == 50


def test_half_the_pullback_and_half_the_wait_is_half_marks():
    # 3 ATRs of 6, and 15 candles of 30.
    assert score_for([100, 100], [94], apart=15)["rejection"] == 50


def test_a_small_quick_swing_scores_low():
    # 1 ATR of 6, and 4 candles of 30.
    assert score_for([100, 100], [98], apart=4)["rejection"] == 15


def test_clear_swings_is_the_average_over_all_pullbacks():
    # 6 ATRs then 3 ATRs is 4.5 on average, which is 75%. 15 candles each time is 50%.
    assert score_for([100, 100, 100], [88, 94], apart=15)["rejection"] == 63


def test_clear_swings_uses_the_atr_at_the_later_touch():
    # The pullback of 12 is 3 ATRs where the ATR is 4. With 4 candles apart: (50% + 13%) / 2.
    atrs = [1, 1, 1, 1, 4]
    assert score_for([100, 100], [88], atrs=atrs)["rejection"] == 32


def test_clear_swings_for_equal_lows():
    assert score_for([100, 100], [112], side="low", apart=30)["rejection"] == 100
    assert score_for([100, 100], [106], side="low", apart=15)["rejection"] == 50


def test_total_is_the_weighted_sum_of_the_parts():
    # Touches 88, Lines up 57, Timeframe 60, Clear swings 100.
    # 30% of 88 + 15% of 57 + 20% of 60 + 35% of 100 = 81.95
    result = score_for([100, 99.57, 100, 100], [88, 88, 88], timeframe="4h", apart=30)
    assert result == {"touches": 88, "tightness": 57, "timeframe": 60, "rejection": 100, "score": 82}


def test_a_big_weekly_level_beats_a_small_daily_one():
    # The two levels Edwin compared on 2026-12-30, in round numbers.
    # Weekly: 30 weeks apart, a 6.5 ATR pullback, touches 82% of the ± apart.
    weekly = score_for([100, 99.18], [87], timeframe="1w", apart=30)
    # Daily: 9 days apart, a 2.4 ATR pullback, touches at exactly the same price.
    daily = score_for([100, 100], [95.2], timeframe="1d", apart=9)
    assert weekly["score"] > daily["score"]
    assert (weekly["score"], daily["score"]) == (71, 57)


# ---------- all the maths together ----------

def test_candles_to_scored_level():
    candles = make_candles(swing_highs([20, 20]) + [9, 8])
    levels = levels_on(group_levels(find_pivots(candles), candles, tolerance=1), "high")
    assert len(levels) == 1
    assert level_state(levels[0], candles, tolerance=1) == "untouched"
    score = score_level(levels[0], candles, compute_atr(candles), tolerance=1, timeframe="1h")
    # Pullback of 11 against an ATR of 34/9 is 2.9 ATRs of 6, so 49%. 6 candles of 30 is 20%.
    assert score == {"touches": 45, "tightness": 100, "timeframe": 40, "rejection": 34, "score": 48}


def test_find_levels_gives_rows_ready_to_save():
    candles = make_candles(swing_highs([20, 20]) + [9, 8])
    rows = [row for row in find_levels(candles, "1h", unit_size=1) if row["side"] == "high"]
    assert len(rows) == 1
    row = rows[0]
    assert row["timeframe"] == "1h"
    assert row["price"] == 20
    assert row["touches"] == 2
    assert row["first_touch"] == candles.index[2].isoformat()
    assert row["last_touch"] == candles.index[8].isoformat()
    assert row["touch_points"] == [
        {"time": candles.index[2].isoformat(), "price": 20},
        {"time": candles.index[8].isoformat(), "price": 20},
    ]
    assert row["spread"] == 0
    # ATR at the last candle is 3, so the ± is 0.2 x 3 = 0.6, rounded to half units: 1.
    assert row["tolerance"] == 1
    assert row["state"] == "untouched"
    assert row["score"] == 48
    assert [row[part] for part in ("score_touches", "score_tightness", "score_timeframe",
                                   "score_rejection")] == [45, 100, 40, 34]


def test_find_levels_with_no_candles():
    assert find_levels(make_candles([]), "1h", unit_size=1) == []

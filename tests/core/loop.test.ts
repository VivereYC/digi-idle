import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MAX_OFFLINE_MS,
  DEFAULT_TICK_MS,
  advanceFixedStep,
  clampDeltaMs,
} from '@core/loop';
import { createRng, restoreRng, type RngState } from '@core/rng';

interface SimState {
  readonly ticks: number;
  readonly elapsedMs: number;
  readonly score: number;
  readonly rng: RngState;
}

function createSimState(seed: number): SimState {
  return {
    ticks: 0,
    elapsedMs: 0,
    score: 0,
    rng: createRng(seed).getState(),
  };
}

function stepSim(state: SimState, tickMs: number): SimState {
  const rng = restoreRng(state.rng);
  const roll = rng.nextInt(1, 10);
  const bonus = rng.chance(0.25) ? 5 : 0;
  return {
    ticks: state.ticks + 1,
    elapsedMs: state.elapsedMs + tickMs,
    score: state.score + roll + bonus,
    rng: rng.getState(),
  };
}

describe('loop defaults', () => {
  it('exposes explicit default tick and offline cap constants', () => {
    expect(DEFAULT_TICK_MS).toBe(100);
    expect(DEFAULT_MAX_OFFLINE_MS).toBe(24 * 60 * 60 * 1000);
  });
});

describe('clampDeltaMs', () => {
  it('passes valid deltas in [0, maxOfflineMs] without clamping', () => {
    expect(clampDeltaMs(0)).toEqual({
      requestedMs: 0,
      clampedMs: 0,
      wasClamped: false,
    });

    const negativeZero = clampDeltaMs(-0);
    expect(Object.is(negativeZero.clampedMs, 0)).toBe(true);
    expect(negativeZero.wasClamped).toBe(false);

    expect(clampDeltaMs(250)).toEqual({
      requestedMs: 250,
      clampedMs: 250,
      wasClamped: false,
    });

    expect(clampDeltaMs(DEFAULT_MAX_OFFLINE_MS)).toEqual({
      requestedMs: DEFAULT_MAX_OFFLINE_MS,
      clampedMs: DEFAULT_MAX_OFFLINE_MS,
      wasClamped: false,
    });
  });

  it('clamps negative, NaN, and infinite deltas to 0 with wasClamped = true', () => {
    expect(clampDeltaMs(-1)).toEqual({
      requestedMs: -1,
      clampedMs: 0,
      wasClamped: true,
    });

    expect(clampDeltaMs(-50_000)).toEqual({
      requestedMs: -50_000,
      clampedMs: 0,
      wasClamped: true,
    });

    const nanResult = clampDeltaMs(Number.NaN);
    expect(Number.isNaN(nanResult.requestedMs)).toBe(true);
    expect(nanResult.clampedMs).toBe(0);
    expect(nanResult.wasClamped).toBe(true);

    expect(clampDeltaMs(Number.POSITIVE_INFINITY)).toEqual({
      requestedMs: Number.POSITIVE_INFINITY,
      clampedMs: 0,
      wasClamped: true,
    });

    expect(clampDeltaMs(Number.NEGATIVE_INFINITY)).toEqual({
      requestedMs: Number.NEGATIVE_INFINITY,
      clampedMs: 0,
      wasClamped: true,
    });
  });

  it('clamps deltas exceeding maxOfflineMs to the configured cap', () => {
    expect(clampDeltaMs(DEFAULT_MAX_OFFLINE_MS + 1)).toEqual({
      requestedMs: DEFAULT_MAX_OFFLINE_MS + 1,
      clampedMs: DEFAULT_MAX_OFFLINE_MS,
      wasClamped: true,
    });

    expect(clampDeltaMs(5_000, 1_000)).toEqual({
      requestedMs: 5_000,
      clampedMs: 1_000,
      wasClamped: true,
    });

    expect(clampDeltaMs(10, 0)).toEqual({
      requestedMs: 10,
      clampedMs: 0,
      wasClamped: true,
    });

    expect(clampDeltaMs(0, 0)).toEqual({
      requestedMs: 0,
      clampedMs: 0,
      wasClamped: false,
    });
  });

  it('rejects negative or non-finite maxOfflineMs', () => {
    expect(() => clampDeltaMs(100, -1)).toThrow(RangeError);
    expect(() => clampDeltaMs(100, -0.001)).toThrow(RangeError);
    expect(() => clampDeltaMs(100, Number.NaN)).toThrow(RangeError);
    expect(() => clampDeltaMs(100, Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => clampDeltaMs(100, Number.NEGATIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('advanceFixedStep', () => {
  describe('tick execution and sub-tick accumulator carryover', () => {
    it('executes exact fixed ticks and carries sub-tick remainders across frames', () => {
      const step = vi.fn((count: number, tickMs: number) => count + tickMs);

      const frame1 = advanceFixedStep({
        state: 0,
        accumulatorMs: 0,
        deltaMs: 35,
        tickMs: 100,
        step,
      });
      expect(frame1).toEqual({
        state: 0,
        accumulatorMs: 35,
        ticksExecuted: 0,
        requestedMs: 35,
        clampedMs: 35,
        wasClamped: false,
      });
      expect(step).not.toHaveBeenCalled();

      const frame2 = advanceFixedStep({
        state: frame1.state,
        accumulatorMs: frame1.accumulatorMs,
        deltaMs: 80,
        tickMs: 100,
        step,
      });
      expect(frame2).toEqual({
        state: 100,
        accumulatorMs: 15,
        ticksExecuted: 1,
        requestedMs: 80,
        clampedMs: 80,
        wasClamped: false,
      });
      expect(step).toHaveBeenCalledTimes(1);
      expect(step).toHaveBeenCalledWith(0, 100);

      const frame3 = advanceFixedStep({
        state: frame2.state,
        accumulatorMs: frame2.accumulatorMs,
        deltaMs: 285,
        tickMs: 100,
        step,
      });
      expect(frame3).toEqual({
        state: 400,
        accumulatorMs: 0,
        ticksExecuted: 3,
        requestedMs: 285,
        clampedMs: 285,
        wasClamped: false,
      });
      expect(step).toHaveBeenCalledTimes(4);
    });

    it('drains a pre-existing accumulator even when deltaMs is 0', () => {
      const result = advanceFixedStep({
        state: 10,
        accumulatorMs: 250,
        deltaMs: 0,
        tickMs: 100,
        step: (state) => state + 1,
      });

      expect(result).toEqual({
        state: 12,
        accumulatorMs: 50,
        ticksExecuted: 2,
        requestedMs: 0,
        clampedMs: 0,
        wasClamped: false,
      });
    });

    it('uses DEFAULT_TICK_MS and DEFAULT_MAX_OFFLINE_MS when omitted', () => {
      const seenTickSizes: number[] = [];
      const result = advanceFixedStep({
        state: 0,
        accumulatorMs: 0,
        deltaMs: 350,
        step: (state, tickMs) => {
          seenTickSizes.push(tickMs);
          return state + 1;
        },
      });

      expect(result).toEqual({
        state: 3,
        accumulatorMs: 50,
        ticksExecuted: 3,
        requestedMs: 350,
        clampedMs: 350,
        wasClamped: false,
      });
      expect(seenTickSizes).toEqual([DEFAULT_TICK_MS, DEFAULT_TICK_MS, DEFAULT_TICK_MS]);
    });
  });

  describe('clamping behavior inside advanceFixedStep', () => {
    it('handles negative, zero, NaN, Infinity, and above-cap deltas accurately', () => {
      const step = (state: number) => state + 1;

      const neg = advanceFixedStep({
        state: 5,
        accumulatorMs: 40,
        deltaMs: -500,
        tickMs: 100,
        step,
      });
      expect(neg).toEqual({
        state: 5,
        accumulatorMs: 40,
        ticksExecuted: 0,
        requestedMs: -500,
        clampedMs: 0,
        wasClamped: true,
      });

      const zero = advanceFixedStep({
        state: 5,
        accumulatorMs: 40,
        deltaMs: 0,
        tickMs: 100,
        step,
      });
      expect(zero).toEqual({
        state: 5,
        accumulatorMs: 40,
        ticksExecuted: 0,
        requestedMs: 0,
        clampedMs: 0,
        wasClamped: false,
      });

      const nan = advanceFixedStep({
        state: 5,
        accumulatorMs: 40,
        deltaMs: Number.NaN,
        tickMs: 100,
        step,
      });
      expect(Number.isNaN(nan.requestedMs)).toBe(true);
      expect(nan.state).toBe(5);
      expect(nan.accumulatorMs).toBe(40);
      expect(nan.ticksExecuted).toBe(0);
      expect(nan.clampedMs).toBe(0);
      expect(nan.wasClamped).toBe(true);

      const posInf = advanceFixedStep({
        state: 5,
        accumulatorMs: 40,
        deltaMs: Number.POSITIVE_INFINITY,
        tickMs: 100,
        step,
      });
      expect(posInf).toEqual({
        state: 5,
        accumulatorMs: 40,
        ticksExecuted: 0,
        requestedMs: Number.POSITIVE_INFINITY,
        clampedMs: 0,
        wasClamped: true,
      });

      const negInf = advanceFixedStep({
        state: 5,
        accumulatorMs: 40,
        deltaMs: Number.NEGATIVE_INFINITY,
        tickMs: 100,
        step,
      });
      expect(negInf).toEqual({
        state: 5,
        accumulatorMs: 40,
        ticksExecuted: 0,
        requestedMs: Number.NEGATIVE_INFINITY,
        clampedMs: 0,
        wasClamped: true,
      });

      const capped = advanceFixedStep({
        state: 5,
        accumulatorMs: 40,
        deltaMs: 10_000,
        tickMs: 100,
        maxOfflineMs: 500,
        step,
      });
      expect(capped).toEqual({
        state: 10,
        accumulatorMs: 40,
        ticksExecuted: 5,
        requestedMs: 10_000,
        clampedMs: 500,
        wasClamped: true,
      });
    });

    it('caps a 72h offline jump to the default 24h window when maxOfflineMs is not overridden', () => {
      const seventyTwoHoursMs = 72 * 60 * 60 * 1000;
      const result = advanceFixedStep({
        state: 0,
        accumulatorMs: 0,
        deltaMs: seventyTwoHoursMs,
        step: (ticks) => ticks + 1,
      });

      expect(result.requestedMs).toBe(seventyTwoHoursMs);
      expect(result.clampedMs).toBe(DEFAULT_MAX_OFFLINE_MS);
      expect(result.wasClamped).toBe(true);
      expect(result.ticksExecuted).toBe(DEFAULT_MAX_OFFLINE_MS / DEFAULT_TICK_MS);
      expect(result.state).toBe(864_000);
      expect(result.accumulatorMs).toBe(0);
    });
  });

  describe('configuration validation', () => {
    const noop = (state: number) => state;

    it('throws RangeError when tickMs <= 0 or non-finite', () => {
      for (const tickMs of [0, -1, -100, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(() =>
          advanceFixedStep({
            state: 0,
            accumulatorMs: 0,
            deltaMs: 100,
            tickMs,
            step: noop,
          }),
        ).toThrow(RangeError);
      }
    });

    it('throws RangeError when maxOfflineMs < 0 or non-finite', () => {
      for (const maxOfflineMs of [-1, -0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(() =>
          advanceFixedStep({
            state: 0,
            accumulatorMs: 0,
            deltaMs: 100,
            maxOfflineMs,
            step: noop,
          }),
        ).toThrow(RangeError);
      }
    });

    it('throws RangeError when accumulatorMs is negative or non-finite', () => {
      for (const accumulatorMs of [-1, -0.01, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(() =>
          advanceFixedStep({
            state: 0,
            accumulatorMs,
            deltaMs: 100,
            step: noop,
          }),
        ).toThrow(RangeError);
      }
    });

    it('throws RangeError when total elapsed time or tick count overflows safe precision', () => {
      expect(() =>
        advanceFixedStep({
          state: 0,
          accumulatorMs: Number.MAX_VALUE,
          deltaMs: Number.MAX_VALUE,
          maxOfflineMs: Number.MAX_VALUE,
          tickMs: 100,
          step: noop,
        }),
      ).toThrow(RangeError);

      expect(() =>
        advanceFixedStep({
          state: 0,
          accumulatorMs: 0,
          deltaMs: 1e20,
          maxOfflineMs: 1e20,
          tickMs: 1,
          step: noop,
        }),
      ).toThrow(RangeError);
    });
  });

  describe('chunked vs. batched simulation equivalence', () => {
    it('produces identical state, tick count, and remainder for irregular small deltas vs. one batch', () => {
      const seed = 424242;
      const tickMs = 100;
      const framePattern = [16, 17, 33, 12, 22, 41, 9, 55, 7, 13];
      const frames: number[] = [];
      for (let i = 0; i < 50; i += 1) {
        frames.push(...framePattern);
      }
      const totalDeltaMs = frames.reduce((sum, delta) => sum + delta, 0);

      let chunkedState = createSimState(seed);
      let chunkedAccumulatorMs = 23;
      let chunkedTicks = 0;

      for (const deltaMs of frames) {
        const res = advanceFixedStep({
          state: chunkedState,
          accumulatorMs: chunkedAccumulatorMs,
          deltaMs,
          tickMs,
          step: stepSim,
        });
        chunkedState = res.state;
        chunkedAccumulatorMs = res.accumulatorMs;
        chunkedTicks += res.ticksExecuted;
      }

      const batched = advanceFixedStep({
        state: createSimState(seed),
        accumulatorMs: 23,
        deltaMs: totalDeltaMs,
        tickMs,
        step: stepSim,
      });

      expect(batched.wasClamped).toBe(false);
      expect(batched.ticksExecuted).toBe(chunkedTicks);
      expect(batched.accumulatorMs).toBe(chunkedAccumulatorMs);
      expect(batched.state).toEqual(chunkedState);
    });

    it('matches across chunked frames, 24h segments, and a single 72h headless soak batch', () => {
      const seed = 20260072;
      const tickMs = 1_000;
      const oneHourMs = 60 * 60 * 1000;
      const seventyTwoHoursMs = 72 * oneHourMs;
      const extraRemainderMs = 640;
      const totalDurationMs = seventyTwoHoursMs + extraRemainderMs;

      // 1. Single 72h+ headless soak batch (explicitly raising maxOfflineMs)
      const singleBatch = advanceFixedStep({
        state: createSimState(seed),
        accumulatorMs: 0,
        deltaMs: totalDurationMs,
        tickMs,
        maxOfflineMs: totalDurationMs,
        step: stepSim,
      });

      // 2. Chunked into three 24h default-cap offline batches + trailing remainder
      let dailyState = createSimState(seed);
      let dailyAccumulatorMs = 0;
      let dailyTicks = 0;
      for (const segmentMs of [
        DEFAULT_MAX_OFFLINE_MS,
        DEFAULT_MAX_OFFLINE_MS,
        DEFAULT_MAX_OFFLINE_MS,
        extraRemainderMs,
      ]) {
        const res = advanceFixedStep({
          state: dailyState,
          accumulatorMs: dailyAccumulatorMs,
          deltaMs: segmentMs,
          tickMs,
          step: stepSim,
        });
        expect(res.wasClamped).toBe(false);
        dailyState = res.state;
        dailyAccumulatorMs = res.accumulatorMs;
        dailyTicks += res.ticksExecuted;
      }

      // 3. Chunked into 72 uneven sub-hour/hour slices summing to the exact same total
      let hourlyState = createSimState(seed);
      let hourlyAccumulatorMs = 0;
      let hourlyTicks = 0;
      const sliceCount = 144;
      const baseSliceMs = Math.floor(totalDurationMs / sliceCount);
      const finalSliceMs = totalDurationMs - baseSliceMs * (sliceCount - 1);

      for (let i = 0; i < sliceCount; i += 1) {
        const deltaMs = i === sliceCount - 1 ? finalSliceMs : baseSliceMs;
        const res = advanceFixedStep({
          state: hourlyState,
          accumulatorMs: hourlyAccumulatorMs,
          deltaMs,
          tickMs,
          step: stepSim,
        });
        hourlyState = res.state;
        hourlyAccumulatorMs = res.accumulatorMs;
        hourlyTicks += res.ticksExecuted;
      }

      expect(singleBatch.wasClamped).toBe(false);
      expect(singleBatch.ticksExecuted).toBe(259_200);
      expect(singleBatch.accumulatorMs).toBe(extraRemainderMs);

      expect(dailyTicks).toBe(singleBatch.ticksExecuted);
      expect(dailyAccumulatorMs).toBe(singleBatch.accumulatorMs);
      expect(dailyState).toEqual(singleBatch.state);

      expect(hourlyTicks).toBe(singleBatch.ticksExecuted);
      expect(hourlyAccumulatorMs).toBe(singleBatch.accumulatorMs);
      expect(hourlyState).toEqual(singleBatch.state);
    });
  });
});

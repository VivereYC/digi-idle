import { describe, expect, it } from 'vitest';
import { Mulberry32Rng, createRng, restoreRng, type RngState } from '@core/rng';

describe('Mulberry32Rng', () => {
  describe('determinism and divergence', () => {
    it('produces identical sequences for identical seeds', () => {
      const rngA = createRng(123456);
      const rngB = new Mulberry32Rng(123456);

      const seqA = Array.from({ length: 50 }, () => rngA.next());
      const seqB = Array.from({ length: 50 }, () => rngB.next());

      expect(seqA).toEqual(seqB);

      const intsA = Array.from({ length: 50 }, () => rngA.nextInt(-10, 10));
      const intsB = Array.from({ length: 50 }, () => rngB.nextInt(-10, 10));

      expect(intsA).toEqual(intsB);

      const chancesA = Array.from({ length: 50 }, () => rngA.chance(0.35));
      const chancesB = Array.from({ length: 50 }, () => rngB.chance(0.35));

      expect(chancesA).toEqual(chancesB);
    });

    it('diverges for different seeds', () => {
      const rngA = createRng(1);
      const rngB = createRng(2);

      const seqA = Array.from({ length: 20 }, () => rngA.next());
      const seqB = Array.from({ length: 20 }, () => rngB.next());

      expect(seqA).not.toEqual(seqB);
    });
  });

  describe('seed normalization', () => {
    it('normalizes 0, negative numbers, floats, and large integers to uint32', () => {
      const zeroRng = createRng(0);
      expect(zeroRng.getState()).toEqual({ state: 0 });
      const firstFromZero = zeroRng.next();
      expect(firstFromZero).toBeGreaterThanOrEqual(0);
      expect(firstFromZero).toBeLessThan(1);

      const negRng = createRng(-1);
      const maxUintRng = createRng(0xffffffff);
      expect(negRng.getState()).toEqual({ state: 0xffffffff });
      expect(negRng.next()).toBe(maxUintRng.next());

      const floatRng = createRng(42.9);
      const intRng = createRng(42);
      expect(floatRng.getState()).toEqual({ state: 42 });
      expect(floatRng.next()).toBe(intRng.next());

      const wrappedRng = createRng(0x100000005);
      const fiveRng = createRng(5);
      expect(wrappedRng.getState()).toEqual({ state: 5 });
      expect(wrappedRng.next()).toBe(fiveRng.next());
    });

    it('rejects non-finite seeds', () => {
      expect(() => createRng(Number.NaN)).toThrow(RangeError);
      expect(() => createRng(Number.POSITIVE_INFINITY)).toThrow(RangeError);
      expect(() => createRng(Number.NEGATIVE_INFINITY)).toThrow(RangeError);
    });
  });

  describe('serialization and mid-stream restoration', () => {
    it('produces the exact same continuation when restored mid-stream via JSON snapshot', () => {
      const original = createRng(987654321);

      for (let i = 0; i < 37; i++) {
        original.next();
      }

      const serialized = JSON.stringify(original.getState());
      const parsed = JSON.parse(serialized) as RngState;
      const restoredViaFactory = restoreRng(parsed);
      const restoredViaStatic = Mulberry32Rng.fromState(parsed);

      const expectedFloats = Array.from({ length: 30 }, () => original.next());
      const restoredFloatsA = Array.from({ length: 30 }, () => restoredViaFactory.next());
      const restoredFloatsB = Array.from({ length: 30 }, () => restoredViaStatic.next());

      expect(restoredFloatsA).toEqual(expectedFloats);
      expect(restoredFloatsB).toEqual(expectedFloats);
      expect(restoredViaFactory.getState()).toEqual(original.getState());
      expect(restoredViaStatic.getState()).toEqual(original.getState());
    });

    it('returns isolated snapshot objects', () => {
      const rng = createRng(100);
      const snapshot = rng.getState() as { state: number };
      snapshot.state = 999999;

      expect(rng.getState()).toEqual({ state: 100 });
    });

    it('rejects invalid state snapshots', () => {
      expect(() => restoreRng({ state: -1 })).toThrow(RangeError);
      expect(() => restoreRng({ state: 0x100000000 })).toThrow(RangeError);
      expect(() => restoreRng({ state: 12.5 })).toThrow(RangeError);
      expect(() => restoreRng({ state: Number.NaN })).toThrow(RangeError);
      expect(() => restoreRng({ state: Number.POSITIVE_INFINITY })).toThrow(RangeError);
    });
  });

  describe('next()', () => {
    it('always returns values in [0, 1)', () => {
      const rng = createRng(2026);
      for (let i = 0; i < 10_000; i++) {
        const value = rng.next();
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
      }
    });
  });

  describe('nextInt(min, max)', () => {
    it('returns inclusive integers covering both min and max bounds', () => {
      const rng = createRng(77);
      const seen = new Set<number>();

      for (let i = 0; i < 500; i++) {
        const value = rng.nextInt(3, 7);
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(3);
        expect(value).toBeLessThanOrEqual(7);
        seen.add(value);
      }

      expect(seen).toEqual(new Set([3, 4, 5, 6, 7]));
    });

    it('handles negative ranges and single-value ranges (min === max)', () => {
      const rng = createRng(31415);
      const seenNeg = new Set<number>();

      for (let i = 0; i < 300; i++) {
        const value = rng.nextInt(-3, -1);
        expect(value).toBeGreaterThanOrEqual(-3);
        expect(value).toBeLessThanOrEqual(-1);
        seenNeg.add(value);
      }
      expect(seenNeg).toEqual(new Set([-3, -2, -1]));

      for (let i = 0; i < 20; i++) {
        expect(rng.nextInt(5, 5)).toBe(5);
        expect(rng.nextInt(-42, -42)).toBe(-42);
      }
    });

    it('rejects invalid ranges, non-integers, and non-finite bounds', () => {
      const rng = createRng(1);

      expect(() => rng.nextInt(5, 4)).toThrow(RangeError);
      expect(() => rng.nextInt(1.5, 5)).toThrow(RangeError);
      expect(() => rng.nextInt(1, 5.2)).toThrow(RangeError);
      expect(() => rng.nextInt(Number.NaN, 5)).toThrow(RangeError);
      expect(() => rng.nextInt(1, Number.POSITIVE_INFINITY)).toThrow(RangeError);
      expect(() => rng.nextInt(Number.NEGATIVE_INFINITY, 1)).toThrow(RangeError);
      expect(() => rng.nextInt(Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toThrow(
        RangeError,
      );
    });
  });

  describe('chance(probability)', () => {
    it('always returns false for 0 and true for 1', () => {
      const rng = createRng(555);

      for (let i = 0; i < 1_000; i++) {
        expect(rng.chance(0)).toBe(false);
        expect(rng.chance(1)).toBe(true);
      }
    });

    it('produces booleans roughly consistent with probability in (0, 1)', () => {
      const rng = createRng(1337);
      let hits = 0;
      const trials = 5_000;

      for (let i = 0; i < trials; i++) {
        if (rng.chance(0.25)) {
          hits += 1;
        }
      }

      const ratio = hits / trials;
      expect(ratio).toBeGreaterThan(0.2);
      expect(ratio).toBeLessThan(0.3);
    });

    it('rejects probabilities outside [0, 1] or non-finite values', () => {
      const rng = createRng(1);

      expect(() => rng.chance(-0.001)).toThrow(RangeError);
      expect(() => rng.chance(1.001)).toThrow(RangeError);
      expect(() => rng.chance(Number.NaN)).toThrow(RangeError);
      expect(() => rng.chance(Number.POSITIVE_INFINITY)).toThrow(RangeError);
      expect(() => rng.chance(Number.NEGATIVE_INFINITY)).toThrow(RangeError);
    });
  });
});

const UINT32_MAX = 0xffffffff;
const UINT32_MODULO = 0x100000000;

export interface RngState {
  readonly state: number;
}

export interface Rng {
  next(): number;
  nextInt(min: number, max: number): number;
  chance(probability: number): boolean;
  getState(): RngState;
}

function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) {
    throw new RangeError(`Seed must be a finite number, received ${seed}.`);
  }
  return seed >>> 0;
}

function validateSnapshotState(snapshot: RngState): number {
  const { state } = snapshot;
  if (!Number.isInteger(state) || state < 0 || state > UINT32_MAX) {
    throw new RangeError(
      `RNG state must be an unsigned 32-bit integer in [0, ${UINT32_MAX}], received ${state}.`,
    );
  }
  return state;
}

export class Mulberry32Rng implements Rng {
  private state: number;

  constructor(seed: number) {
    this.state = normalizeSeed(seed);
  }

  static fromState(snapshot: RngState): Mulberry32Rng {
    return new Mulberry32Rng(validateSnapshotState(snapshot));
  }

  getState(): RngState {
    return { state: this.state };
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_MODULO;
  }

  nextInt(min: number, max: number): number {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
      throw new RangeError(`Bounds must be finite safe integers, received [${min}, ${max}].`);
    }
    if (min > max) {
      throw new RangeError(`Invalid range: min (${min}) must be <= max (${max}).`);
    }

    const span = max - min + 1;
    if (!Number.isSafeInteger(span)) {
      throw new RangeError(`Range span [${min}, ${max}] exceeds safe integer precision.`);
    }

    return min + Math.floor(this.next() * span);
  }

  chance(probability: number): boolean {
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
      throw new RangeError(
        `Probability must be a finite number in [0, 1], received ${probability}.`,
      );
    }
    return this.next() < probability;
  }
}

export function createRng(seed: number): Mulberry32Rng {
  return new Mulberry32Rng(seed);
}

export function restoreRng(snapshot: RngState): Mulberry32Rng {
  return Mulberry32Rng.fromState(snapshot);
}

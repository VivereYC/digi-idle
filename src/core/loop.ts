export const DEFAULT_TICK_MS = 100;
export const DEFAULT_MAX_OFFLINE_MS = 24 * 60 * 60 * 1000;

export type StepFn<TState> = (state: TState, tickMs: number) => TState;

export interface ClampDeltaResult {
  readonly requestedMs: number;
  readonly clampedMs: number;
  readonly wasClamped: boolean;
}

export interface FixedStepConfig {
  readonly tickMs?: number;
  readonly maxOfflineMs?: number;
}

export interface AdvanceLoopParams<TState> extends FixedStepConfig {
  readonly state: TState;
  readonly accumulatorMs: number;
  readonly deltaMs: number;
  readonly step: StepFn<TState>;
}

export interface AdvanceLoopResult<TState> {
  readonly state: TState;
  readonly accumulatorMs: number;
  readonly ticksExecuted: number;
  readonly requestedMs: number;
  readonly clampedMs: number;
  readonly wasClamped: boolean;
}

function validateTickMs(tickMs: number): void {
  if (!Number.isFinite(tickMs) || tickMs <= 0) {
    throw new RangeError(`tickMs must be a finite number > 0, received ${tickMs}.`);
  }
}

function validateMaxOfflineMs(maxOfflineMs: number): void {
  if (!Number.isFinite(maxOfflineMs) || maxOfflineMs < 0) {
    throw new RangeError(`maxOfflineMs must be a finite number >= 0, received ${maxOfflineMs}.`);
  }
}

function validateAccumulatorMs(accumulatorMs: number): void {
  if (!Number.isFinite(accumulatorMs) || accumulatorMs < 0) {
    throw new RangeError(
      `accumulatorMs must be a finite number >= 0, received ${accumulatorMs}.`,
    );
  }
}

export function clampDeltaMs(
  deltaMs: number,
  maxOfflineMs: number = DEFAULT_MAX_OFFLINE_MS,
): ClampDeltaResult {
  validateMaxOfflineMs(maxOfflineMs);

  if (!Number.isFinite(deltaMs) || deltaMs < 0) {
    return {
      requestedMs: deltaMs,
      clampedMs: 0,
      wasClamped: true,
    };
  }

  if (deltaMs > maxOfflineMs) {
    return {
      requestedMs: deltaMs,
      clampedMs: maxOfflineMs,
      wasClamped: true,
    };
  }

  return {
    requestedMs: deltaMs,
    clampedMs: deltaMs === 0 ? 0 : deltaMs,
    wasClamped: false,
  };
}

export function advanceFixedStep<TState>(
  params: AdvanceLoopParams<TState>,
): AdvanceLoopResult<TState> {
  const tickMs = params.tickMs ?? DEFAULT_TICK_MS;
  const maxOfflineMs = params.maxOfflineMs ?? DEFAULT_MAX_OFFLINE_MS;

  validateTickMs(tickMs);
  validateMaxOfflineMs(maxOfflineMs);
  validateAccumulatorMs(params.accumulatorMs);

  const { requestedMs, clampedMs, wasClamped } = clampDeltaMs(params.deltaMs, maxOfflineMs);

  const totalMs = params.accumulatorMs + clampedMs;
  if (!Number.isFinite(totalMs)) {
    throw new RangeError(
      `Combined accumulatorMs (${params.accumulatorMs}) and clampedMs (${clampedMs}) overflowed finite range.`,
    );
  }

  const ticksExecuted = Math.floor(totalMs / tickMs);
  if (!Number.isSafeInteger(ticksExecuted)) {
    throw new RangeError(
      `Computed tick count (${ticksExecuted}) exceeds safe integer precision.`,
    );
  }

  const rawRemainder = totalMs - ticksExecuted * tickMs;
  const accumulatorMs = rawRemainder <= 0 ? 0 : rawRemainder;

  let currentState = params.state;
  for (let i = 0; i < ticksExecuted; i += 1) {
    currentState = params.step(currentState, tickMs);
  }

  return {
    state: currentState,
    accumulatorMs,
    ticksExecuted,
    requestedMs,
    clampedMs,
    wasClamped,
  };
}

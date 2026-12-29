import process from 'node:process';
import { DEFAULT_TICK_MS } from '@core/loop';
import {
  advanceGame,
  createInitialGameState,
  gameStateSchema,
  getStageCap,
  getTotalStats,
  setActiveTask,
  type GameState,
  type TrainingActionId,
} from '@game/index';

const SOAK_HOURS = 72;
const SOAK_DURATION_MS = SOAK_HOURS * 60 * 60 * 1000;
const EXPECTED_TICKS = SOAK_DURATION_MS / DEFAULT_TICK_MS;
const DEFAULT_SEED = 20260072;
const SOAK_ACTION: TrainingActionId = 'strength_training';

function runSoak(seed: number) {
  const initial = setActiveTask(createInitialGameState(seed), SOAK_ACTION);
  return advanceGame(initial, SOAK_DURATION_MS, {
    tickMs: DEFAULT_TICK_MS,
    maxOfflineMs: SOAK_DURATION_MS,
  });
}

function collectInvariantErrors(
  state: GameState,
  ticksExecuted: number,
  wasClamped: boolean,
): string[] {
  const errors: string[] = [];
  const stageCap = getStageCap(state);
  const totalStats = getTotalStats(state);

  if (wasClamped) {
    errors.push('Soak delta was unexpectedly clamped.');
  }

  if (ticksExecuted !== EXPECTED_TICKS) {
    errors.push(`Expected ${EXPECTED_TICKS} ticks, executed ${ticksExecuted}.`);
  }

  const numericChecks: Array<[string, number]> = [
    ['currentHp', state.currentHp],
    ['accumulatorMs', state.accumulatorMs],
    ['rng.state', state.rng.state],
    ['trainedStats.hp', state.trainedStats.hp],
    ['trainedStats.atk', state.trainedStats.atk],
    ['trainedStats.def', state.trainedStats.def],
    ['trainedStats.spd', state.trainedStats.spd],
    ['totalStats.hp', totalStats.hp],
    ['totalStats.atk', totalStats.atk],
    ['totalStats.def', totalStats.def],
    ['totalStats.spd', totalStats.spd],
    ['inventory.data_fragment', state.inventory.data_fragment],
    ['inventory.dragon_data', state.inventory.dragon_data],
    ['inventory.beast_data', state.inventory.beast_data],
  ];

  if (state.activeTask.kind === 'training') {
    numericChecks.push(['activeTask.progressMs', state.activeTask.progressMs]);
  }

  for (const [label, value] of numericChecks) {
    if (!Number.isFinite(value)) {
      errors.push(`${label} is not finite (${value}).`);
    } else if (value < 0) {
      errors.push(`${label} is negative (${value}).`);
    }
  }

  for (const stat of ['hp', 'atk', 'def', 'spd'] as const) {
    if (state.trainedStats[stat] > stageCap) {
      errors.push(
        `trainedStats.${stat} (${state.trainedStats[stat]}) exceeds stage cap (${stageCap}).`,
      );
    }
  }

  if (state.currentHp > totalStats.hp) {
    errors.push(`currentHp (${state.currentHp}) exceeds total HP (${totalStats.hp}).`);
  }

  if (state.inventory.data_fragment <= 0) {
    errors.push(`Expected positive data_fragment drops over ${SOAK_HOURS}h soak.`);
  }

  const parsed = gameStateSchema.safeParse(state);
  if (!parsed.success) {
    errors.push(`Schema validation failed: ${parsed.error.message}`);
  }

  return errors;
}

function main(): void {
  const runA = runSoak(DEFAULT_SEED);
  const runB = runSoak(DEFAULT_SEED);

  const errors = collectInvariantErrors(runA.state, runA.ticksExecuted, runA.wasClamped);

  const isDeterministic =
    runA.ticksExecuted === runB.ticksExecuted &&
    JSON.stringify(runA.state) === JSON.stringify(runB.state);

  if (!isDeterministic) {
    errors.push('Determinism mismatch between two runs with identical seed.');
  }

  const totalStats = getTotalStats(runA.state);
  const stageCap = getStageCap(runA.state);

  console.log(`72h CLI Soak Summary (seed=${DEFAULT_SEED}, action=${SOAK_ACTION})`);
  console.log(`- Ticks executed : ${runA.ticksExecuted.toLocaleString()}`);
  console.log(
    `- Trained stats  : hp=${runA.state.trainedStats.hp}, atk=${runA.state.trainedStats.atk}, def=${runA.state.trainedStats.def}, spd=${runA.state.trainedStats.spd} (cap=${stageCap})`,
  );
  console.log(
    `- Total stats    : hp=${totalStats.hp}, atk=${totalStats.atk}, def=${totalStats.def}, spd=${totalStats.spd}`,
  );
  console.log(`- Data fragments : ${runA.state.inventory.data_fragment}`);
  console.log(`- Determinism    : ${isDeterministic ? 'PASS' : 'FAIL'}`);

  if (errors.length > 0) {
    console.error('Soak invariant failures:');
    for (const error of errors) {
      console.error(`  - ${error}`);
    }
    process.exitCode = 1;
  }
}

main();

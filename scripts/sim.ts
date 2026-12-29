import process from 'node:process';
import { DEFAULT_TICK_MS } from '@core/loop';
import {
  STAGE_STAT_CAPS,
  advanceGame,
  createInitialGameState,
  gameStateSchema,
  getSpeciesDefinition,
  getStageCap,
  getTotalStats,
  setActiveTask,
  type EnemyId,
  type GameState,
  type TrainingActionId,
} from '@game/index';

const SOAK_HOURS = 72;
const SOAK_DURATION_MS = SOAK_HOURS * 60 * 60 * 1000;
const EXPECTED_TICKS = SOAK_DURATION_MS / DEFAULT_TICK_MS;
const DEFAULT_SEED = 20260072;
const SOAK_ACTION: TrainingActionId = 'strength_training';
const SOAK_ENEMY: EnemyId = 'goblimon';
const MAX_COMBAT_WINS_72H = 129_600;

function runTrainingSoak(seed: number) {
  const initial = setActiveTask(createInitialGameState(seed), SOAK_ACTION);
  return advanceGame(initial, SOAK_DURATION_MS, {
    tickMs: DEFAULT_TICK_MS,
    maxOfflineMs: SOAK_DURATION_MS,
  });
}

function createMaxCappedGreymonState(seed: number): GameState {
  const base = createInitialGameState(seed);
  const greymon = getSpeciesDefinition('greymon');
  const cap = STAGE_STAT_CAPS[greymon.stage];
  const trainedStats = { hp: cap, atk: cap, def: cap, spd: cap };
  const maxHp = greymon.baseStats.hp + trainedStats.hp;

  return setActiveTask(
    {
      ...base,
      speciesId: 'greymon',
      trainedStats,
      currentHp: maxHp,
    },
    { kind: 'combat', enemyId: SOAK_ENEMY },
  );
}

function runCombatSoak(seed: number) {
  const initial = createMaxCappedGreymonState(seed);
  return advanceGame(initial, SOAK_DURATION_MS, {
    tickMs: DEFAULT_TICK_MS,
    maxOfflineMs: SOAK_DURATION_MS,
  });
}

function collectCommonInvariantErrors(
  labelPrefix: string,
  state: GameState,
  ticksExecuted: number,
  wasClamped: boolean,
): string[] {
  const errors: string[] = [];
  const stageCap = getStageCap(state);
  const totalStats = getTotalStats(state);

  if (wasClamped) {
    errors.push(`[${labelPrefix}] Soak delta was unexpectedly clamped.`);
  }

  if (ticksExecuted !== EXPECTED_TICKS) {
    errors.push(
      `[${labelPrefix}] Expected ${EXPECTED_TICKS} ticks, executed ${ticksExecuted}.`,
    );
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
  } else if (state.activeTask.kind === 'combat') {
    numericChecks.push(
      ['activeTask.enemyCurrentHp', state.activeTask.enemyCurrentHp],
      ['activeTask.playerAttackTimerMs', state.activeTask.playerAttackTimerMs],
      ['activeTask.enemyAttackTimerMs', state.activeTask.enemyAttackTimerMs],
      ['activeTask.respawnRemainingMs', state.activeTask.respawnRemainingMs],
      ['activeTask.wins', state.activeTask.wins],
    );
  }

  for (const [label, value] of numericChecks) {
    if (!Number.isFinite(value)) {
      errors.push(`[${labelPrefix}] ${label} is not finite (${value}).`);
    } else if (value < 0) {
      errors.push(`[${labelPrefix}] ${label} is negative (${value}).`);
    } else if (!Number.isSafeInteger(Math.trunc(value))) {
      errors.push(`[${labelPrefix}] ${label} exceeds safe integer bounds (${value}).`);
    }
  }

  for (const stat of ['hp', 'atk', 'def', 'spd'] as const) {
    if (state.trainedStats[stat] > stageCap) {
      errors.push(
        `[${labelPrefix}] trainedStats.${stat} (${state.trainedStats[stat]}) exceeds stage cap (${stageCap}).`,
      );
    }
  }

  if (state.currentHp > totalStats.hp) {
    errors.push(
      `[${labelPrefix}] currentHp (${state.currentHp}) exceeds total HP (${totalStats.hp}).`,
    );
  }

  const parsed = gameStateSchema.safeParse(state);
  if (!parsed.success) {
    errors.push(`[${labelPrefix}] Schema validation failed: ${parsed.error.message}`);
  }

  return errors;
}

function collectTrainingErrors(
  state: GameState,
  ticksExecuted: number,
  wasClamped: boolean,
): string[] {
  const errors = collectCommonInvariantErrors('training', state, ticksExecuted, wasClamped);

  if (state.inventory.data_fragment <= 0) {
    errors.push(`[training] Expected positive data_fragment drops over ${SOAK_HOURS}h soak.`);
  }

  return errors;
}

function collectCombatErrors(
  state: GameState,
  ticksExecuted: number,
  wasClamped: boolean,
): string[] {
  const errors = collectCommonInvariantErrors('combat', state, ticksExecuted, wasClamped);

  if (state.activeTask.kind !== 'combat') {
    errors.push(
      `[combat] Expected activeTask.kind === 'combat', received '${state.activeTask.kind}'.`,
    );
  } else {
    if (state.activeTask.wins <= 0) {
      errors.push(`[combat] Expected positive wins, received ${state.activeTask.wins}.`);
    }
    if (state.activeTask.wins > MAX_COMBAT_WINS_72H) {
      errors.push(
        `[combat] Wins (${state.activeTask.wins}) exceeded theoretical 72h max (${MAX_COMBAT_WINS_72H}).`,
      );
    }
    if (state.inventory.data_fragment !== state.activeTask.wins) {
      errors.push(
        `[combat] Expected data_fragment (${state.inventory.data_fragment}) to equal wins (${state.activeTask.wins}).`,
      );
    }
  }

  if (state.inventory.data_fragment <= 0) {
    errors.push('[combat] Expected positive data_fragment drops.');
  }
  if (state.inventory.dragon_data <= 0) {
    errors.push('[combat] Expected positive dragon_data drops.');
  }
  if (state.inventory.beast_data <= 0) {
    errors.push('[combat] Expected positive beast_data drops.');
  }

  return errors;
}

function main(): void {
  const trainingA = runTrainingSoak(DEFAULT_SEED);
  const trainingB = runTrainingSoak(DEFAULT_SEED);
  const trainingDeterministic =
    trainingA.ticksExecuted === trainingB.ticksExecuted &&
    JSON.stringify(trainingA.state) === JSON.stringify(trainingB.state);

  const combatA = runCombatSoak(DEFAULT_SEED);
  const combatB = runCombatSoak(DEFAULT_SEED);
  const combatDeterministic =
    combatA.ticksExecuted === combatB.ticksExecuted &&
    JSON.stringify(combatA.state) === JSON.stringify(combatB.state);

  const errors = [
    ...collectTrainingErrors(trainingA.state, trainingA.ticksExecuted, trainingA.wasClamped),
    ...collectCombatErrors(combatA.state, combatA.ticksExecuted, combatA.wasClamped),
  ];

  if (!trainingDeterministic) {
    errors.push('[training] Determinism mismatch between two runs with identical seed.');
  }
  if (!combatDeterministic) {
    errors.push('[combat] Determinism mismatch between two runs with identical seed.');
  }

  const trainingTotals = getTotalStats(trainingA.state);
  const trainingCap = getStageCap(trainingA.state);

  console.log(`72h Training Soak Summary (seed=${DEFAULT_SEED}, action=${SOAK_ACTION})`);
  console.log(`- Ticks executed : ${trainingA.ticksExecuted.toLocaleString()}`);
  console.log(
    `- Trained stats  : hp=${trainingA.state.trainedStats.hp}, atk=${trainingA.state.trainedStats.atk}, def=${trainingA.state.trainedStats.def}, spd=${trainingA.state.trainedStats.spd} (cap=${trainingCap})`,
  );
  console.log(
    `- Total stats    : hp=${trainingTotals.hp}, atk=${trainingTotals.atk}, def=${trainingTotals.def}, spd=${trainingTotals.spd}`,
  );
  console.log(`- Data fragments : ${trainingA.state.inventory.data_fragment}`);
  console.log(`- Determinism    : ${trainingDeterministic ? 'PASS' : 'FAIL'}`);

  const combatTotals = getTotalStats(combatA.state);
  const combatWins = combatA.state.activeTask.kind === 'combat' ? combatA.state.activeTask.wins : 0;

  console.log('');
  console.log(`72h Combat Soak Summary (seed=${DEFAULT_SEED}, greymon vs ${SOAK_ENEMY})`);
  console.log(`- Ticks executed : ${combatA.ticksExecuted.toLocaleString()}`);
  console.log(
    `- Total stats    : hp=${combatTotals.hp}, atk=${combatTotals.atk}, def=${combatTotals.def}, spd=${combatTotals.spd}`,
  );
  console.log(`- Wins           : ${combatWins.toLocaleString()} (max=${MAX_COMBAT_WINS_72H.toLocaleString()})`);
  console.log(
    `- Loot drops     : data_fragment=${combatA.state.inventory.data_fragment.toLocaleString()}, dragon_data=${combatA.state.inventory.dragon_data.toLocaleString()}, beast_data=${combatA.state.inventory.beast_data.toLocaleString()}`,
  );
  console.log(`- Determinism    : ${combatDeterministic ? 'PASS' : 'FAIL'}`);

  if (errors.length > 0) {
    console.error('Soak invariant failures:');
    for (const error of errors) {
      console.error(`  - ${error}`);
    }
    process.exitCode = 1;
  }
}

main();

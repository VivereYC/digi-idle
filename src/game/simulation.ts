import { advanceFixedStep } from '@core/loop';
import { restoreRng } from '@core/rng';
import { stepCombatTick } from './combat';
import { getSpeciesDefinition, getTrainingAction } from './data';
import { getStageCap } from './state';
import type {
  AdvanceGameOptions,
  AdvanceGameResult,
  CombatEventHandler,
  GameState,
} from './types';

function validateTickMs(tickMs: number): void {
  if (!Number.isFinite(tickMs) || tickMs <= 0) {
    throw new RangeError(`tickMs must be a finite number > 0, received ${tickMs}.`);
  }
}

export function stepGameTick(
  state: GameState,
  tickMs: number,
  onCombatEvent?: CombatEventHandler,
): GameState {
  validateTickMs(tickMs);

  if (state.activeTask.kind === 'combat') {
    return stepCombatTick(state, tickMs, onCombatEvent);
  }

  if (state.activeTask.kind !== 'training') {
    return state;
  }

  const action = getTrainingAction(state.activeTask.actionId);
  const nextProgressMs = state.activeTask.progressMs + tickMs;

  if (nextProgressMs < action.cycleMs) {
    return {
      ...state,
      activeTask: {
        ...state.activeTask,
        progressMs: nextProgressMs,
      },
    };
  }

  const species = getSpeciesDefinition(state.speciesId);
  const stageCap = getStageCap(state);
  const rng = restoreRng(state.rng);

  const trainedStats = { ...state.trainedStats };
  const inventory = { ...state.inventory };
  let currentHp = state.currentHp;
  let progressMs = nextProgressMs;

  while (progressMs >= action.cycleMs) {
    progressMs -= action.cycleMs;

    const previousStat = trainedStats[action.stat];
    const nextStat = Math.min(stageCap, previousStat + action.statGain);
    trainedStats[action.stat] = nextStat;

    if (action.stat === 'hp' && nextStat > previousStat) {
      const maxHp = species.baseStats.hp + trainedStats.hp;
      currentHp = Math.min(maxHp, currentHp + (nextStat - previousStat));
    }

    if (rng.chance(action.bonusDrop.chance)) {
      inventory[action.bonusDrop.itemId] += action.bonusDrop.quantity;
    }
  }

  return {
    ...state,
    trainedStats,
    currentHp,
    activeTask: {
      kind: 'training',
      actionId: state.activeTask.actionId,
      progressMs,
    },
    inventory,
    rng: rng.getState(),
  };
}

export function advanceGame(
  state: GameState,
  deltaMs: number,
  options?: AdvanceGameOptions,
): AdvanceGameResult {
  const onCombatEvent = options?.onCombatEvent;
  const result = advanceFixedStep({
    state,
    accumulatorMs: state.accumulatorMs,
    deltaMs,
    tickMs: options?.tickMs,
    maxOfflineMs: options?.maxOfflineMs,
    step: onCombatEvent
      ? (currentState, tickMs) => stepGameTick(currentState, tickMs, onCombatEvent)
      : stepGameTick,
  });

  const nextState: GameState =
    result.state.accumulatorMs === result.accumulatorMs
      ? result.state
      : {
          ...result.state,
          accumulatorMs: result.accumulatorMs,
        };

  return {
    state: nextState,
    ticksExecuted: result.ticksExecuted,
    requestedMs: result.requestedMs,
    clampedMs: result.clampedMs,
    wasClamped: result.wasClamped,
  };
}

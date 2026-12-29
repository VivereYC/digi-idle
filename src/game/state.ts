import { createRng } from '@core/rng';
import {
  ENEMY_IDS,
  STAGE_STAT_CAPS,
  STARTER_SPECIES_ID,
  createEmptyInventory,
  getEnemyDefinition,
  getSpeciesDefinition,
} from './data';
import type { EnemyId, GameState, Stats, TaskSelection, TrainingActionId } from './types';

function createZeroStats(): Stats {
  return {
    hp: 0,
    atk: 0,
    def: 0,
    spd: 0,
  };
}

export function createInitialGameState(seed: number): GameState {
  const starter = getSpeciesDefinition(STARTER_SPECIES_ID);
  const rng = createRng(seed);

  return {
    speciesId: starter.id,
    trainedStats: createZeroStats(),
    currentHp: starter.baseStats.hp,
    activeTask: { kind: 'idle' },
    inventory: createEmptyInventory(),
    rng: rng.getState(),
    accumulatorMs: 0,
  };
}

export function getStageCap(state: Pick<GameState, 'speciesId'>): number {
  const species = getSpeciesDefinition(state.speciesId);
  return STAGE_STAT_CAPS[species.stage];
}

export function getTotalStats(state: Pick<GameState, 'speciesId' | 'trainedStats'>): Stats {
  const { baseStats } = getSpeciesDefinition(state.speciesId);
  const { trainedStats } = state;

  return {
    hp: baseStats.hp + trainedStats.hp,
    atk: baseStats.atk + trainedStats.atk,
    def: baseStats.def + trainedStats.def,
    spd: baseStats.spd + trainedStats.spd,
  };
}

function isEnemyId(value: string): value is EnemyId {
  return (ENEMY_IDS as readonly string[]).includes(value);
}

export function setActiveTask(state: GameState, task: TaskSelection): GameState {
  const leavingCombat = state.activeTask.kind === 'combat';

  if (task === 'idle' || (typeof task === 'object' && task.kind === 'idle')) {
    if (state.activeTask.kind === 'idle') {
      return state;
    }
    return {
      ...state,
      currentHp: leavingCombat ? getTotalStats(state).hp : state.currentHp,
      activeTask: { kind: 'idle' },
    };
  }

  if (
    (typeof task === 'string' && isEnemyId(task)) ||
    (typeof task === 'object' && task.kind === 'combat')
  ) {
    const enemyId: EnemyId = typeof task === 'string' ? task : task.enemyId;

    if (state.activeTask.kind === 'combat' && state.activeTask.enemyId === enemyId) {
      return state;
    }

    const enemy = getEnemyDefinition(enemyId);
    return {
      ...state,
      currentHp: leavingCombat ? getTotalStats(state).hp : state.currentHp,
      activeTask: {
        kind: 'combat',
        enemyId,
        phase: 'fighting',
        enemyCurrentHp: enemy.stats.hp,
        playerAttackTimerMs: 0,
        enemyAttackTimerMs: 0,
        respawnRemainingMs: 0,
        wins: 0,
      },
    };
  }

  const actionId: TrainingActionId = typeof task === 'string' ? task : task.actionId;

  if (state.activeTask.kind === 'training' && state.activeTask.actionId === actionId) {
    return state;
  }

  return {
    ...state,
    currentHp: leavingCombat ? getTotalStats(state).hp : state.currentHp,
    activeTask: {
      kind: 'training',
      actionId,
      progressMs: 0,
    },
  };
}

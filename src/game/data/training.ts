import type { TrainingActionDefinition, TrainingActionId } from '../types';

export const TRAINING_CYCLE_MS = 3_000;
export const TRAINING_DROP_CHANCE = 0.1;

export const TRAINING_ACTION_IDS = [
  'strength_training',
  'defense_training',
  'speed_training',
  'hp_training',
] as const;

export const TRAINING_ACTIONS: Readonly<Record<TrainingActionId, TrainingActionDefinition>> = {
  strength_training: {
    id: 'strength_training',
    name: 'Strength Training',
    cycleMs: TRAINING_CYCLE_MS,
    stat: 'atk',
    statGain: 1,
    bonusDrop: {
      itemId: 'data_fragment',
      quantity: 1,
      chance: TRAINING_DROP_CHANCE,
    },
  },
  defense_training: {
    id: 'defense_training',
    name: 'Defense Training',
    cycleMs: TRAINING_CYCLE_MS,
    stat: 'def',
    statGain: 1,
    bonusDrop: {
      itemId: 'data_fragment',
      quantity: 1,
      chance: TRAINING_DROP_CHANCE,
    },
  },
  speed_training: {
    id: 'speed_training',
    name: 'Speed Training',
    cycleMs: TRAINING_CYCLE_MS,
    stat: 'spd',
    statGain: 1,
    bonusDrop: {
      itemId: 'data_fragment',
      quantity: 1,
      chance: TRAINING_DROP_CHANCE,
    },
  },
  hp_training: {
    id: 'hp_training',
    name: 'HP Training',
    cycleMs: TRAINING_CYCLE_MS,
    stat: 'hp',
    statGain: 1,
    bonusDrop: {
      itemId: 'data_fragment',
      quantity: 1,
      chance: TRAINING_DROP_CHANCE,
    },
  },
};

export function getTrainingAction(actionId: TrainingActionId): TrainingActionDefinition {
  return TRAINING_ACTIONS[actionId];
}

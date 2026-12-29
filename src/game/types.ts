import type { RngState } from '@core/rng';

export type StatKey = 'hp' | 'atk' | 'def' | 'spd';

export interface Stats {
  readonly hp: number;
  readonly atk: number;
  readonly def: number;
  readonly spd: number;
}

export type EvolutionStage = 'in-training' | 'rookie' | 'champion';

export type SpeciesId = 'koromon' | 'agumon' | 'greymon' | 'tyrannomon';

export interface SpeciesDefinition {
  readonly id: SpeciesId;
  readonly name: string;
  readonly stage: EvolutionStage;
  readonly baseStats: Stats;
}

export type TrainingActionId =
  | 'strength_training'
  | 'defense_training'
  | 'speed_training'
  | 'hp_training';

export type ItemId = 'data_fragment' | 'dragon_data' | 'beast_data';

export interface ItemDefinition {
  readonly id: ItemId;
  readonly name: string;
}

export type Inventory = Readonly<Record<ItemId, number>>;

export interface TrainingBonusDrop {
  readonly itemId: ItemId;
  readonly quantity: number;
  readonly chance: number;
}

export interface TrainingActionDefinition {
  readonly id: TrainingActionId;
  readonly name: string;
  readonly cycleMs: number;
  readonly stat: StatKey;
  readonly statGain: number;
  readonly bonusDrop: TrainingBonusDrop;
}

export interface IdleTask {
  readonly kind: 'idle';
}

export interface TrainingTask {
  readonly kind: 'training';
  readonly actionId: TrainingActionId;
  readonly progressMs: number;
}

export type ActiveTask = IdleTask | TrainingTask;

export type TaskSelection =
  | 'idle'
  | TrainingActionId
  | { readonly kind: 'idle' }
  | { readonly kind: 'training'; readonly actionId: TrainingActionId };

export interface GameState {
  readonly speciesId: SpeciesId;
  readonly trainedStats: Stats;
  readonly currentHp: number;
  readonly activeTask: ActiveTask;
  readonly inventory: Inventory;
  readonly rng: RngState;
  readonly accumulatorMs: number;
}

export interface AdvanceGameOptions {
  readonly tickMs?: number;
  readonly maxOfflineMs?: number;
}

export interface AdvanceGameResult {
  readonly state: GameState;
  readonly ticksExecuted: number;
  readonly requestedMs: number;
  readonly clampedMs: number;
  readonly wasClamped: boolean;
}

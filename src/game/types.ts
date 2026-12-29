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

export type EnemyId = 'goblimon';

export interface EnemyLootDrop {
  readonly itemId: ItemId;
  readonly quantity: number;
  readonly chance: number;
}

export interface EnemyDefinition {
  readonly id: EnemyId;
  readonly name: string;
  readonly stats: Stats;
  readonly lootTable: readonly EnemyLootDrop[];
}

export type CombatPhase = 'fighting' | 'respawning';

export interface CombatTask {
  readonly kind: 'combat';
  readonly enemyId: EnemyId;
  readonly phase: CombatPhase;
  readonly enemyCurrentHp: number;
  readonly playerAttackTimerMs: number;
  readonly enemyAttackTimerMs: number;
  readonly respawnRemainingMs: number;
  readonly wins: number;
}

export interface CombatDamageRoll {
  readonly baseDamage: number;
  readonly variance: number;
  readonly isCrit: boolean;
  readonly critMultiplier: number;
  readonly finalDamage: number;
}

export interface CombatLootDrop {
  readonly itemId: ItemId;
  readonly quantity: number;
}

export interface PlayerAttackCombatEvent {
  readonly kind: 'player_attack';
  readonly enemyId: EnemyId;
  readonly damage: number;
  readonly isCrit: boolean;
  readonly enemyRemainingHp: number;
}

export interface EnemyAttackCombatEvent {
  readonly kind: 'enemy_attack';
  readonly enemyId: EnemyId;
  readonly damage: number;
  readonly isCrit: boolean;
  readonly playerRemainingHp: number;
}

export interface VictoryCombatEvent {
  readonly kind: 'victory';
  readonly enemyId: EnemyId;
  readonly wins: number;
  readonly lootDrops: readonly CombatLootDrop[];
}

export interface DefeatCombatEvent {
  readonly kind: 'defeat';
  readonly enemyId: EnemyId;
}

export type CombatEvent =
  | PlayerAttackCombatEvent
  | EnemyAttackCombatEvent
  | VictoryCombatEvent
  | DefeatCombatEvent;

export type CombatEventHandler = (event: CombatEvent) => void;

export interface IdleTask {
  readonly kind: 'idle';
}

export interface TrainingTask {
  readonly kind: 'training';
  readonly actionId: TrainingActionId;
  readonly progressMs: number;
}

export type ActiveTask = IdleTask | TrainingTask | CombatTask;

export type TaskSelection =
  | 'idle'
  | TrainingActionId
  | EnemyId
  | { readonly kind: 'idle' }
  | { readonly kind: 'training'; readonly actionId: TrainingActionId }
  | { readonly kind: 'combat'; readonly enemyId: EnemyId };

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
  readonly onCombatEvent?: CombatEventHandler;
}

export interface AdvanceGameResult {
  readonly state: GameState;
  readonly ticksExecuted: number;
  readonly requestedMs: number;
  readonly clampedMs: number;
  readonly wasClamped: boolean;
}

export interface StatRequirement {
  readonly stat: StatKey;
  readonly minTotal: number;
}

export interface ItemRequirement {
  readonly itemId: ItemId;
  readonly quantity: number;
}

export interface DigivolutionEdge {
  readonly fromSpeciesId: SpeciesId;
  readonly toSpeciesId: SpeciesId;
  readonly statRequirements: readonly StatRequirement[];
  readonly itemCosts: readonly ItemRequirement[];
}

export interface StatRequirementCheck {
  readonly stat: StatKey;
  readonly current: number;
  readonly required: number;
  readonly met: boolean;
}

export interface ItemRequirementCheck {
  readonly itemId: ItemId;
  readonly current: number;
  readonly required: number;
  readonly met: boolean;
}

export interface DigivolutionEvaluation {
  readonly fromSpeciesId: SpeciesId;
  readonly toSpeciesId: SpeciesId;
  readonly edge: DigivolutionEdge;
  readonly statChecks: readonly StatRequirementCheck[];
  readonly itemChecks: readonly ItemRequirementCheck[];
  readonly statsMet: boolean;
  readonly itemsMet: boolean;
  readonly canDigivolve: boolean;
}

export type DigivolutionErrorCode =
  | 'INVALID_TRANSITION'
  | 'INSUFFICIENT_STATS'
  | 'INSUFFICIENT_ITEMS'
  | 'REQUIREMENTS_NOT_MET';

export interface DigivolveSuccess {
  readonly ok: true;
  readonly state: GameState;
  readonly fromSpeciesId: SpeciesId;
  readonly toSpeciesId: SpeciesId;
  readonly consumedItems: readonly ItemRequirement[];
  readonly restoredHp: number;
}

export interface DigivolveFailure {
  readonly ok: false;
  readonly code: DigivolutionErrorCode;
  readonly message: string;
  readonly fromSpeciesId: SpeciesId;
  readonly toSpeciesId: SpeciesId;
  readonly evaluation?: DigivolutionEvaluation;
}

export type DigivolveResult = DigivolveSuccess | DigivolveFailure;

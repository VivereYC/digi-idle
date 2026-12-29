import { getDigivolutionEdge, getDigivolutionEdgesFrom } from './data';
import { getTotalStats } from './state';
import type {
  DigivolutionEdge,
  DigivolutionErrorCode,
  DigivolutionEvaluation,
  DigivolveResult,
  GameState,
  ItemRequirementCheck,
  SpeciesId,
  StatRequirementCheck,
} from './types';

type DigivolutionInspectableState = Pick<GameState, 'speciesId' | 'trainedStats' | 'inventory'>;

function evaluateEdge(
  state: DigivolutionInspectableState,
  edge: DigivolutionEdge,
): DigivolutionEvaluation {
  const totalStats = getTotalStats(state);

  const statChecks: StatRequirementCheck[] = edge.statRequirements.map((requirement) => {
    const current = totalStats[requirement.stat];
    return {
      stat: requirement.stat,
      current,
      required: requirement.minTotal,
      met: current >= requirement.minTotal,
    };
  });

  const itemChecks: ItemRequirementCheck[] = edge.itemCosts.map((cost) => {
    const current = state.inventory[cost.itemId];
    return {
      itemId: cost.itemId,
      current,
      required: cost.quantity,
      met: current >= cost.quantity,
    };
  });

  const statsMet = statChecks.every((check) => check.met);
  const itemsMet = itemChecks.every((check) => check.met);

  return {
    fromSpeciesId: edge.fromSpeciesId,
    toSpeciesId: edge.toSpeciesId,
    edge,
    statChecks,
    itemChecks,
    statsMet,
    itemsMet,
    canDigivolve: statsMet && itemsMet,
  };
}

export function evaluateDigivolution(
  state: DigivolutionInspectableState,
  targetSpeciesId: SpeciesId,
): DigivolutionEvaluation | null {
  const edge = getDigivolutionEdge(state.speciesId, targetSpeciesId);
  if (!edge) {
    return null;
  }

  return evaluateEdge(state, edge);
}

export function getDigivolutionOptions(
  state: DigivolutionInspectableState,
): readonly DigivolutionEvaluation[] {
  return getDigivolutionEdgesFrom(state.speciesId).map((edge) => evaluateEdge(state, edge));
}

export function digivolve(state: GameState, targetSpeciesId: SpeciesId): DigivolveResult {
  const evaluation = evaluateDigivolution(state, targetSpeciesId);
  if (!evaluation) {
    return {
      ok: false,
      code: 'INVALID_TRANSITION',
      message: `Cannot digivolve from ${state.speciesId} to ${targetSpeciesId}.`,
      fromSpeciesId: state.speciesId,
      toSpeciesId: targetSpeciesId,
    };
  }

  if (!evaluation.canDigivolve) {
    let code: DigivolutionErrorCode;
    let message: string;

    if (!evaluation.statsMet && !evaluation.itemsMet) {
      code = 'REQUIREMENTS_NOT_MET';
      message = `Insufficient stats and items to digivolve from ${state.speciesId} to ${targetSpeciesId}.`;
    } else if (!evaluation.statsMet) {
      code = 'INSUFFICIENT_STATS';
      message = `Insufficient stats to digivolve from ${state.speciesId} to ${targetSpeciesId}.`;
    } else {
      code = 'INSUFFICIENT_ITEMS';
      message = `Insufficient items to digivolve from ${state.speciesId} to ${targetSpeciesId}.`;
    }

    return {
      ok: false,
      code,
      message,
      fromSpeciesId: state.speciesId,
      toSpeciesId: targetSpeciesId,
      evaluation,
    };
  }

  const nextInventory = { ...state.inventory };
  for (const cost of evaluation.edge.itemCosts) {
    nextInventory[cost.itemId] -= cost.quantity;
  }

  const nextTrainedStats = { ...state.trainedStats };
  const restoredHp = getTotalStats({
    speciesId: targetSpeciesId,
    trainedStats: nextTrainedStats,
  }).hp;

  const nextState: GameState = {
    ...state,
    speciesId: targetSpeciesId,
    trainedStats: nextTrainedStats,
    currentHp: restoredHp,
    inventory: nextInventory,
  };

  return {
    ok: true,
    state: nextState,
    fromSpeciesId: state.speciesId,
    toSpeciesId: targetSpeciesId,
    consumedItems: evaluation.edge.itemCosts,
    restoredHp,
  };
}

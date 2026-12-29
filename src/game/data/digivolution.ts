import type { DigivolutionEdge, SpeciesId } from '../types';

export const DIGIVOLUTION_EDGES: readonly DigivolutionEdge[] = [
  {
    fromSpeciesId: 'koromon',
    toSpeciesId: 'agumon',
    statRequirements: [
      { stat: 'hp', minTotal: 30 },
      { stat: 'atk', minTotal: 15 },
      { stat: 'def', minTotal: 10 },
      { stat: 'spd', minTotal: 10 },
    ],
    itemCosts: [],
  },
  {
    fromSpeciesId: 'agumon',
    toSpeciesId: 'greymon',
    statRequirements: [
      { stat: 'atk', minTotal: 56 },
      { stat: 'spd', minTotal: 44 },
    ],
    itemCosts: [{ itemId: 'dragon_data', quantity: 5 }],
  },
  {
    fromSpeciesId: 'agumon',
    toSpeciesId: 'tyrannomon',
    statRequirements: [
      { stat: 'hp', minTotal: 95 },
      { stat: 'def', minTotal: 48 },
    ],
    itemCosts: [{ itemId: 'beast_data', quantity: 5 }],
  },
];

export const DIGIVOLUTION_GRAPH: Readonly<Record<SpeciesId, readonly DigivolutionEdge[]>> = {
  koromon: DIGIVOLUTION_EDGES.filter((edge) => edge.fromSpeciesId === 'koromon'),
  agumon: DIGIVOLUTION_EDGES.filter((edge) => edge.fromSpeciesId === 'agumon'),
  greymon: [],
  tyrannomon: [],
};

export function getDigivolutionEdgesFrom(speciesId: SpeciesId): readonly DigivolutionEdge[] {
  return DIGIVOLUTION_GRAPH[speciesId];
}

export function getDigivolutionEdge(
  fromSpeciesId: SpeciesId,
  toSpeciesId: SpeciesId,
): DigivolutionEdge | undefined {
  return DIGIVOLUTION_GRAPH[fromSpeciesId].find((edge) => edge.toSpeciesId === toSpeciesId);
}

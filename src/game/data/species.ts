import type { EvolutionStage, SpeciesDefinition, SpeciesId } from '../types';

export const STAGE_STAT_CAPS: Readonly<Record<EvolutionStage, number>> = {
  'in-training': 15,
  rookie: 60,
  champion: 150,
};

export const STARTER_SPECIES_ID: SpeciesId = 'koromon';

export const SPECIES_IDS = ['koromon', 'agumon', 'greymon', 'tyrannomon'] as const;

export const SPECIES_CATALOG: Readonly<Record<SpeciesId, SpeciesDefinition>> = {
  koromon: {
    id: 'koromon',
    name: 'Koromon',
    stage: 'in-training',
    baseStats: {
      hp: 20,
      atk: 5,
      def: 4,
      spd: 5,
    },
  },
  agumon: {
    id: 'agumon',
    name: 'Agumon',
    stage: 'rookie',
    baseStats: {
      hp: 50,
      atk: 16,
      def: 12,
      spd: 14,
    },
  },
  greymon: {
    id: 'greymon',
    name: 'Greymon',
    stage: 'champion',
    baseStats: {
      hp: 110,
      atk: 42,
      def: 28,
      spd: 36,
    },
  },
  tyrannomon: {
    id: 'tyrannomon',
    name: 'Tyrannomon',
    stage: 'champion',
    baseStats: {
      hp: 140,
      atk: 32,
      def: 42,
      spd: 24,
    },
  },
};

export function getSpeciesDefinition(speciesId: SpeciesId): SpeciesDefinition {
  return SPECIES_CATALOG[speciesId];
}

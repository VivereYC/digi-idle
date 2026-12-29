import type { Inventory, ItemDefinition, ItemId } from '../types';

export const ITEM_IDS = ['data_fragment', 'dragon_data', 'beast_data'] as const;

export const ITEMS_CATALOG: Readonly<Record<ItemId, ItemDefinition>> = {
  data_fragment: {
    id: 'data_fragment',
    name: 'Data Fragment',
  },
  dragon_data: {
    id: 'dragon_data',
    name: 'Dragon Data',
  },
  beast_data: {
    id: 'beast_data',
    name: 'Beast Data',
  },
};

export function createEmptyInventory(): Inventory {
  return {
    data_fragment: 0,
    dragon_data: 0,
    beast_data: 0,
  };
}

export function getItemDefinition(itemId: ItemId): ItemDefinition {
  return ITEMS_CATALOG[itemId];
}

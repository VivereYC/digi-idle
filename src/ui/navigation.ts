export type ViewId =
  | 'overview'
  | 'digimon'
  | 'inventory'
  | 'training'
  | 'combat'
  | 'settings';

export interface NavItem {
  readonly id: ViewId;
  readonly label: string;
  readonly description: string;
  readonly section: 'primary' | 'utility';
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Live status, active task, and quick actions',
    section: 'primary',
  },
  {
    id: 'digimon',
    label: 'Digimon',
    description: 'Partner stats and manual Digivolution',
    section: 'primary',
  },
  {
    id: 'training',
    label: 'Training',
    description: 'Stat drills and bonus Data Fragment drops',
    section: 'primary',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    description: 'Bank data items and quantities',
    section: 'primary',
  },
  {
    id: 'combat',
    label: 'Combat',
    description: 'Auto-combat arena and loot farming',
    section: 'primary',
  },
  {
    id: 'settings',
    label: 'Save & Settings',
    description: 'Export, import, and reset save data',
    section: 'utility',
  },
] as const;

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = NAV_ITEMS.filter(
  (item) => item.section === 'primary',
);

export const UTILITY_NAV_ITEMS: readonly NavItem[] = NAV_ITEMS.filter(
  (item) => item.section === 'utility',
);

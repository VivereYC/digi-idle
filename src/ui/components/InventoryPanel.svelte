<script lang="ts">
  import { ITEMS_CATALOG, ITEM_IDS, type Inventory } from '@game/index';

  interface Props {
    inventory: Inventory;
  }

  let { inventory }: Props = $props();

  const itemRows = $derived(
    ITEM_IDS.map((itemId) => ({
      itemId,
      name: ITEMS_CATALOG[itemId].name,
      count: inventory[itemId],
    })),
  );
</script>

<section class="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-5 shadow-lg shadow-black/25">
  <h2 class="text-base font-bold tracking-tight text-white">Bank Inventory</h2>
  <p class="mt-0.5 text-xs text-slate-400">Stackable data collected from training and combat.</p>

  <div class="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
    {#each itemRows as row (row.itemId)}
      <div class="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-3 sm:flex-col sm:items-start sm:gap-1">
        <span class="text-xs font-medium text-slate-300">{row.name}</span>
        <span class="font-mono text-lg font-bold text-cyan-300 tabular-nums">
          {row.count.toLocaleString()}
        </span>
      </div>
    {/each}
  </div>
</section>

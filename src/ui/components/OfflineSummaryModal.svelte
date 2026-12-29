<script lang="ts">
  import { ITEMS_CATALOG, ITEM_IDS } from '@game/index';
  import { STAT_KEYS, STAT_LABELS, formatDurationMs } from '../format';
  import type { OfflineCatchUpSummary } from '../storage';

  interface Props {
    summary: OfflineCatchUpSummary;
    onDismiss: () => void;
  }

  let { summary, onDismiss }: Props = $props();

  const statEntries = $derived(
    STAT_KEYS.filter((stat) => summary.statGains[stat] > 0).map((stat) => ({
      stat,
      gain: summary.statGains[stat],
    })),
  );

  const itemEntries = $derived(
    ITEM_IDS.filter((itemId) => summary.itemGains[itemId] > 0).map((itemId) => ({
      itemId,
      name: ITEMS_CATALOG[itemId].name,
      gain: summary.itemGains[itemId],
    })),
  );

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      onDismiss();
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div
  class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
  role="dialog"
  aria-modal="true"
  aria-labelledby="offline-summary-title"
>
  <div class="w-full max-w-md rounded-2xl border border-cyan-500/40 bg-slate-900 p-6 shadow-2xl shadow-black/60">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h2 id="offline-summary-title" class="text-lg font-bold text-white">
          Offline Catch-Up Complete
        </h2>
        <p class="mt-1 text-xs text-slate-400">
          Away for <span class="font-mono font-semibold text-cyan-300">{formatDurationMs(summary.clampedMs)}</span>
          <span class="mx-1.5 text-slate-600">•</span>
          <span class="font-mono">{summary.ticksExecuted.toLocaleString()}</span> ticks simulated
        </p>
      </div>
    </div>

    {#if summary.wasClamped}
      <div class="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
        Elapsed time ({formatDurationMs(summary.requestedMs)}) exceeded the 24-hour single-session cap
        and was clamped safely.
      </div>
    {/if}

    {#if summary.safeRetreat}
      <div class="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
        Your Digimon was defeated during auto-combat, restored to full HP, and safely retreated to Idle.
      </div>
    {/if}

    <div class="mt-4 space-y-3 text-sm">
      {#if summary.combatWins > 0}
        <div class="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Combat Wins</span>
          <span class="font-mono font-bold text-emerald-300 tabular-nums">+{summary.combatWins.toLocaleString()}</span>
        </div>
      {/if}

      <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">Trained Stat Gains</div>
        {#if statEntries.length === 0}
          <p class="mt-1.5 text-xs text-slate-500">No trained stat increases while away.</p>
        {:else}
          <div class="mt-2 flex flex-wrap gap-2">
            {#each statEntries as entry (entry.stat)}
              <span class="rounded-md border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-cyan-200 tabular-nums">
                +{entry.gain} {STAT_LABELS[entry.stat]}
              </span>
            {/each}
          </div>
        {/if}
      </div>

      <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">Items Collected</div>
        {#if itemEntries.length === 0}
          <p class="mt-1.5 text-xs text-slate-500">No items dropped while away.</p>
        {:else}
          <div class="mt-2 flex flex-wrap gap-2">
            {#each itemEntries as entry (entry.itemId)}
              <span class="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-200 tabular-nums">
                +{entry.gain.toLocaleString()} {entry.name}
              </span>
            {/each}
          </div>
        {/if}
      </div>
    </div>

    <button
      type="button"
      onclick={onDismiss}
      class="mt-5 w-full cursor-pointer rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-cyan-300"
    >
      Continue
    </button>
  </div>
</div>

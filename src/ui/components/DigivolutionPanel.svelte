<script lang="ts">
  import {
    getItemDefinition,
    getSpeciesDefinition,
    type DigivolutionEvaluation,
    type DigivolveResult,
    type SpeciesDefinition,
    type SpeciesId,
  } from '@game/index';
  import { STAGE_LABELS, STAT_LABELS } from '../format';

  interface Props {
    species: SpeciesDefinition;
    options: readonly DigivolutionEvaluation[];
    onDigivolve: (targetSpeciesId: SpeciesId) => DigivolveResult;
  }

  let { species, options, onDigivolve }: Props = $props();

  let statusMessage = $state<string | null>(null);

  const optionCards = $derived(
    options.map((option) => ({
      option,
      target: getSpeciesDefinition(option.toSpeciesId),
      itemRows: option.itemChecks.map((check) => ({
        ...check,
        itemName: getItemDefinition(check.itemId).name,
      })),
    })),
  );

  function handleDigivolve(targetSpeciesId: SpeciesId): void {
    const result = onDigivolve(targetSpeciesId);
    if (result.ok) {
      const target = getSpeciesDefinition(result.toSpeciesId);
      statusMessage = `Digivolved into ${target.name}! Trained stats preserved and HP restored to ${result.restoredHp}.`;
    } else {
      statusMessage = result.message;
    }
  }
</script>

<section class="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-5 shadow-lg shadow-black/25">
  <div class="flex items-center justify-between gap-2">
    <div>
      <h2 class="text-base font-bold tracking-tight text-white">Digivolution</h2>
      <p class="text-xs text-slate-400">
        Manual evolution. Trained stats are preserved; required items are consumed.
      </p>
    </div>
  </div>

  {#if statusMessage}
    <div class="mt-3 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
      {statusMessage}
    </div>
  {/if}

  {#if options.length === 0}
    <div class="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4">
      <div class="text-sm font-semibold text-amber-200">Max MVP Stage Reached</div>
      <p class="mt-1 text-xs text-slate-300">
        {species.name} ({STAGE_LABELS[species.stage]}) is a top-stage MVP form. You can continue training
        stats up to the stage cap or farming Wild Goblimon.
      </p>
    </div>
  {:else}
    <div class="mt-4 space-y-3">
      {#each optionCards as card (card.option.toSpeciesId)}
        <div
          class={`rounded-xl border p-4 transition ${
            card.option.canDigivolve
              ? 'border-amber-400/60 bg-amber-950/20'
              : 'border-slate-800 bg-slate-950/70'
          }`}
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-sm font-bold text-white">{card.target.name}</span>
              <span class="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                {STAGE_LABELS[card.target.stage]}
              </span>
            </div>

            <button
              type="button"
              disabled={!card.option.canDigivolve}
              onclick={() => handleDigivolve(card.option.toSpeciesId)}
              class={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                card.option.canDigivolve
                  ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'cursor-not-allowed border border-slate-800 bg-slate-800/70 text-slate-500'
              }`}
            >
              Digivolve
            </button>
          </div>

          <div class="mt-3 space-y-2">
            <div>
              <div class="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Stat Requirements
              </div>
              <div class="flex flex-wrap gap-1.5">
                {#each card.option.statChecks as check (check.stat)}
                  <span
                    class={`rounded-md border px-2 py-0.5 font-mono text-xs tabular-nums ${
                      check.met
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300'
                    }`}
                  >
                    {STAT_LABELS[check.stat]} {check.current} / {check.required}
                  </span>
                {/each}
              </div>
            </div>

            <div>
              <div class="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Item Cost
              </div>
              {#if card.itemRows.length === 0}
                <span class="text-xs text-slate-400">None</span>
              {:else}
                <div class="flex flex-wrap gap-1.5">
                  {#each card.itemRows as check (check.itemId)}
                    <span
                      class={`rounded-md border px-2 py-0.5 font-mono text-xs tabular-nums ${
                        check.met
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300'
                      }`}
                    >
                      {check.itemName}: {check.current} / {check.required}
                    </span>
                  {/each}
                </div>
              {/if}
            </div>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</section>

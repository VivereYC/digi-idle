<script lang="ts">
  import {
    getEnemyDefinition,
    getTrainingAction,
    type ActiveTask,
    type SpeciesDefinition,
    type Stats,
  } from '@game/index';
  import {
    STAGE_LABELS,
    STAT_KEYS,
    STAT_LABELS,
    clampProgressPercent,
  } from '../format';

  interface Props {
    species: SpeciesDefinition;
    totalStats: Stats;
    trainedStats: Stats;
    currentHp: number;
    stageCap: number;
    activeTask: ActiveTask;
  }

  let { species, totalStats, trainedStats, currentHp, stageCap, activeTask }: Props = $props();

  const hpPercent = $derived(clampProgressPercent(currentHp, totalStats.hp));

  const taskLabel = $derived.by(() => {
    if (activeTask.kind === 'idle') {
      return 'Idle';
    }
    if (activeTask.kind === 'training') {
      return getTrainingAction(activeTask.actionId).name;
    }
    const enemy = getEnemyDefinition(activeTask.enemyId);
    return activeTask.phase === 'respawning'
      ? `Respawning ${enemy.name}`
      : `Fighting ${enemy.name}`;
  });

  const taskBadgeClass = $derived.by(() => {
    if (activeTask.kind === 'training') {
      return 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200';
    }
    if (activeTask.kind === 'combat') {
      return 'border-rose-500/40 bg-rose-500/15 text-rose-200';
    }
    return 'border-slate-700 bg-slate-800/80 text-slate-300';
  });

  const stageBadgeClass = $derived.by(() => {
    if (species.stage === 'champion') {
      return 'border-amber-400/40 bg-amber-400/15 text-amber-200';
    }
    if (species.stage === 'rookie') {
      return 'border-sky-400/40 bg-sky-400/15 text-sky-200';
    }
    return 'border-teal-400/40 bg-teal-400/15 text-teal-200';
  });

  const statRows = $derived(
    STAT_KEYS.map((stat) => {
      const trained = trainedStats[stat];
      return {
        stat,
        label: STAT_LABELS[stat],
        total: totalStats[stat],
        base: species.baseStats[stat],
        trained,
        capPercent: clampProgressPercent(trained, stageCap),
        isCapped: trained >= stageCap,
      };
    }),
  );
</script>

<section class="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-5 shadow-lg shadow-black/25">
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div>
      <div class="flex items-center gap-2.5">
        <h2 class="text-xl font-bold tracking-tight text-white">{species.name}</h2>
        <span class={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${stageBadgeClass}`}>
          {STAGE_LABELS[species.stage]}
        </span>
      </div>
      <p class="mt-1 text-xs text-slate-400">
        Stage trained cap: <span class="font-mono font-semibold text-slate-200">{stageCap}</span> per stat
      </p>
    </div>

    <span class={`rounded-full border px-3 py-1 text-xs font-medium ${taskBadgeClass}`}>
      {taskLabel}
    </span>
  </div>

  <div class="mt-4">
    <div class="mb-1.5 flex items-center justify-between text-xs">
      <span class="font-semibold uppercase tracking-wider text-slate-400">HP</span>
      <span class="font-mono font-semibold text-emerald-300 tabular-nums">
        {currentHp} / {totalStats.hp}
      </span>
    </div>
    <div
      class="h-3 w-full overflow-hidden rounded-full bg-slate-800"
      role="progressbar"
      aria-label="Digimon HP"
      aria-valuenow={currentHp}
      aria-valuemin={0}
      aria-valuemax={totalStats.hp}
    >
      <div
        class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-[width] duration-100"
        style={`width: ${hpPercent}%`}
      ></div>
    </div>
  </div>

  <div class="mt-4 grid grid-cols-2 gap-3">
    {#each statRows as row (row.stat)}
      <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
        <div class="flex items-baseline justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {row.label}
          </span>
          <span class="font-mono text-lg font-bold text-white tabular-nums">{row.total}</span>
        </div>

        <div class="mt-1 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
          <span>Base {row.base}</span>
          <span class={row.isCapped ? 'font-semibold text-amber-300' : 'text-cyan-300'}>
            +{row.trained} / {stageCap}
          </span>
        </div>

        <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            class={`h-full rounded-full transition-[width] duration-100 ${
              row.isCapped ? 'bg-amber-400' : 'bg-cyan-400'
            }`}
            style={`width: ${row.capPercent}%`}
          ></div>
        </div>
      </div>
    {/each}
  </div>
</section>

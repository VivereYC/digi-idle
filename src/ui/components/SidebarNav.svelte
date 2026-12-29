<script lang="ts">
  import {
    getEnemyDefinition,
    getTrainingAction,
    type ActiveTask,
    type SpeciesDefinition,
  } from '@game/index';
  import { STAGE_LABELS, clampProgressPercent } from '../format';
  import {
    PRIMARY_NAV_ITEMS,
    UTILITY_NAV_ITEMS,
    type ViewId,
  } from '../navigation';

  interface Props {
    activeView: ViewId;
    onSelectView: (view: ViewId) => void;
    species: SpeciesDefinition;
    currentHp: number;
    maxHp: number;
    activeTask: ActiveTask;
    canDigivolve: boolean;
  }

  let {
    activeView,
    onSelectView,
    species,
    currentHp,
    maxHp,
    activeTask,
    canDigivolve,
  }: Props = $props();

  const hpPercent = $derived(clampProgressPercent(currentHp, maxHp));

  const activeTaskSummary = $derived.by(() => {
    if (activeTask.kind === 'idle') {
      return 'Idle';
    }
    if (activeTask.kind === 'training') {
      return getTrainingAction(activeTask.actionId).name;
    }
    const enemy = getEnemyDefinition(activeTask.enemyId);
    return activeTask.phase === 'respawning'
      ? `Respawning ${enemy.name}`
      : `Fighting ${enemy.name} (${activeTask.wins}W)`;
  });

  const activeTaskDotClass = $derived.by(() => {
    if (activeTask.kind === 'training') {
      return 'bg-cyan-400';
    }
    if (activeTask.kind === 'combat') {
      return 'bg-rose-400';
    }
    return 'bg-slate-500';
  });
</script>

<!-- Mobile compact top bar + scrollable tabs -->
<div class="border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md md:hidden">
  <div class="flex items-center justify-between gap-3 px-4 py-3">
    <div class="flex items-center gap-2.5">
      <div class="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-500/15 font-mono text-xs font-black text-cyan-300">
        DI
      </div>
      <div>
        <div class="text-sm font-bold leading-tight text-white">digi-idle</div>
        <div class="flex items-center gap-1.5 text-[11px] text-slate-400">
          <span class={`inline-block h-1.5 w-1.5 rounded-full ${activeTaskDotClass}`}></span>
          <span class="truncate">{activeTaskSummary}</span>
        </div>
      </div>
    </div>

    <div class="text-right font-mono text-xs text-emerald-300 tabular-nums">
      {species.name} • {currentHp}/{maxHp}
    </div>
  </div>

  <nav
    aria-label="Primary navigation"
    class="flex gap-1.5 overflow-x-auto px-3 pb-2.5"
  >
    {#each [...PRIMARY_NAV_ITEMS, ...UTILITY_NAV_ITEMS] as item (item.id)}
      <button
        type="button"
        onclick={() => onSelectView(item.id)}
        aria-current={activeView === item.id ? 'page' : undefined}
        class={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
          activeView === item.id
            ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
            : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
        }`}
      >
        <span>{item.label}</span>
        {#if item.id === 'digimon' && canDigivolve}
          <span class="h-2 w-2 rounded-full bg-amber-400" title="Digivolution ready"></span>
        {:else if item.id === 'training' && activeTask.kind === 'training'}
          <span class="h-2 w-2 rounded-full bg-cyan-400" title="Training active"></span>
        {:else if item.id === 'combat' && activeTask.kind === 'combat'}
          <span class="h-2 w-2 rounded-full bg-rose-400" title="Combat active"></span>
        {/if}
      </button>
    {/each}
  </nav>
</div>

<!-- Desktop persistent left sidebar -->
<aside
  aria-label="Sidebar navigation"
  class="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-slate-800/90 md:bg-slate-950/75"
>
  <div class="flex items-center gap-3 border-b border-slate-800/80 px-5 py-4">
    <div class="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 font-mono text-sm font-black text-cyan-300">
      DI
    </div>
    <div>
      <h1 class="text-base font-bold tracking-tight text-white">digi-idle</h1>
      <p class="text-[11px] text-slate-400">Digital Monster Idle RPG</p>
    </div>
  </div>

  <!-- Persistent live partner strip -->
  <div class="border-b border-slate-800/80 px-4 py-3.5">
    <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
      <div class="flex items-center justify-between gap-2">
        <span class="text-sm font-bold text-white">{species.name}</span>
        <span class="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
          {STAGE_LABELS[species.stage]}
        </span>
      </div>

      <div class="mt-2">
        <div class="mb-1 flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span class="text-slate-400">HP</span>
          <span class="text-emerald-300">{currentHp} / {maxHp}</span>
        </div>
        <div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            class="h-full rounded-full bg-emerald-400 transition-[width] duration-100"
            style={`width: ${hpPercent}%`}
          ></div>
        </div>
      </div>

      <div class="mt-2.5 flex items-center gap-2 text-[11px] text-slate-300">
        <span class={`inline-block h-2 w-2 shrink-0 rounded-full ${activeTaskDotClass}`}></span>
        <span class="truncate">{activeTaskSummary}</span>
      </div>
    </div>
  </div>

  <nav class="flex flex-1 flex-col justify-between p-3" aria-label="Main views">
    <div class="space-y-1">
      <div class="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Menu
      </div>
      {#each PRIMARY_NAV_ITEMS as item (item.id)}
        <button
          type="button"
          onclick={() => onSelectView(item.id)}
          aria-current={activeView === item.id ? 'page' : undefined}
          class={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition ${
            activeView === item.id
              ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
              : 'border-transparent text-slate-300 hover:border-slate-800 hover:bg-slate-900/70 hover:text-white'
          }`}
        >
          <span>{item.label}</span>
          {#if item.id === 'digimon' && canDigivolve}
            <span class="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
              Ready
            </span>
          {:else if item.id === 'training' && activeTask.kind === 'training'}
            <span class="h-2 w-2 rounded-full bg-cyan-400" title="Training active"></span>
          {:else if item.id === 'combat' && activeTask.kind === 'combat'}
            <span class="h-2 w-2 rounded-full bg-rose-400" title="Combat active"></span>
          {/if}
        </button>
      {/each}
    </div>

    <div class="mt-4 border-t border-slate-800/80 pt-3">
      {#each UTILITY_NAV_ITEMS as item (item.id)}
        <button
          type="button"
          onclick={() => onSelectView(item.id)}
          aria-current={activeView === item.id ? 'page' : undefined}
          class={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition ${
            activeView === item.id
              ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
              : 'border-transparent text-slate-400 hover:border-slate-800 hover:bg-slate-900/70 hover:text-slate-200'
          }`}
        >
          <span>{item.label}</span>
        </button>
      {/each}
    </div>
  </nav>
</aside>

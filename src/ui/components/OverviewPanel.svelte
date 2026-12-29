<script lang="ts">
  import {
    COMBAT_RESPAWN_MS,
    getEnemyDefinition,
    getSpeciesDefinition,
    getTrainingAction,
    type ActiveTask,
    type DigivolutionEvaluation,
    type Inventory,
    type SpeciesDefinition,
    type Stats,
    type TaskSelection,
  } from '@game/index';
  import { clampProgressPercent, formatSeconds } from '../format';
  import type { ViewId } from '../navigation';
  import DigimonStatusCard from './DigimonStatusCard.svelte';
  import InventoryPanel from './InventoryPanel.svelte';

  interface Props {
    species: SpeciesDefinition;
    totalStats: Stats;
    trainedStats: Stats;
    currentHp: number;
    stageCap: number;
    activeTask: ActiveTask;
    inventory: Inventory;
    digivolutionOptions: readonly DigivolutionEvaluation[];
    onSelectTask: (task: TaskSelection) => void;
    onNavigate: (view: ViewId) => void;
  }

  let {
    species,
    totalStats,
    trainedStats,
    currentHp,
    stageCap,
    activeTask,
    inventory,
    digivolutionOptions,
    onSelectTask,
    onNavigate,
  }: Props = $props();

  const readyEvolutions = $derived(
    digivolutionOptions
      .filter((option) => option.canDigivolve)
      .map((option) => getSpeciesDefinition(option.toSpeciesId).name),
  );

  const activeTraining = $derived(
    activeTask.kind === 'training'
      ? {
          action: getTrainingAction(activeTask.actionId),
          progressMs: activeTask.progressMs,
          progressPercent: clampProgressPercent(
            activeTask.progressMs,
            getTrainingAction(activeTask.actionId).cycleMs,
          ),
        }
      : null,
  );

  const activeCombat = $derived(
    activeTask.kind === 'combat'
      ? {
          task: activeTask,
          enemy: getEnemyDefinition(activeTask.enemyId),
          enemyHpPercent: clampProgressPercent(
            activeTask.enemyCurrentHp,
            getEnemyDefinition(activeTask.enemyId).stats.hp,
          ),
          respawnPercent: clampProgressPercent(
            COMBAT_RESPAWN_MS - activeTask.respawnRemainingMs,
            COMBAT_RESPAWN_MS,
          ),
        }
      : null,
  );
</script>

<div class="space-y-5">
  {#if readyEvolutions.length > 0}
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/10 p-4">
      <div>
        <div class="text-sm font-bold text-amber-200">Digivolution Ready!</div>
        <p class="mt-0.5 text-xs text-amber-100/80">
          {species.name} meets all requirements to evolve into {readyEvolutions.join(' or ')}.
        </p>
      </div>
      <button
        type="button"
        onclick={() => onNavigate('digimon')}
        class="cursor-pointer rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
      >
        Open Digimon
      </button>
    </div>
  {/if}

  <div class="grid grid-cols-1 gap-5 xl:grid-cols-12">
    <div class="xl:col-span-6">
      <DigimonStatusCard
        {species}
        {totalStats}
        {trainedStats}
        {currentHp}
        {stageCap}
        {activeTask}
      />
    </div>

    <div class="space-y-5 xl:col-span-6">
      <section class="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-5 shadow-lg shadow-black/25">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-bold tracking-tight text-white">Active Task</h2>
          {#if activeTask.kind !== 'idle'}
            <button
              type="button"
              onclick={() => onSelectTask('idle')}
              class="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
            >
              Stop (Idle)
            </button>
          {/if}
        </div>

        {#if activeTraining}
          <div class="mt-3 rounded-xl border border-cyan-500/30 bg-cyan-950/25 p-4">
            <div class="flex items-center justify-between gap-2 text-sm">
              <span class="font-semibold text-cyan-200">{activeTraining.action.name}</span>
              <span class="font-mono text-xs text-slate-300 tabular-nums">
                {formatSeconds(activeTraining.progressMs)} / {formatSeconds(activeTraining.action.cycleMs)}
              </span>
            </div>
            <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                class="h-full rounded-full bg-cyan-400 transition-[width] duration-100"
                style={`width: ${activeTraining.progressPercent}%`}
              ></div>
            </div>
          </div>
        {:else if activeCombat}
          <div class="mt-3 rounded-xl border border-rose-500/30 bg-rose-950/20 p-4">
            <div class="flex items-center justify-between gap-2 text-sm">
              <span class="font-semibold text-rose-200">
                {activeCombat.task.phase === 'respawning'
                  ? `Respawning ${activeCombat.enemy.name}`
                  : `Fighting ${activeCombat.enemy.name}`}
              </span>
              <span class="font-mono text-xs text-emerald-300 tabular-nums">
                Wins: {activeCombat.task.wins}
              </span>
            </div>

            {#if activeCombat.task.phase === 'respawning'}
              <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  class="h-full rounded-full bg-amber-400 transition-[width] duration-100"
                  style={`width: ${activeCombat.respawnPercent}%`}
                ></div>
              </div>
            {:else}
              <div class="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-300 tabular-nums">
                <span>{activeCombat.enemy.name} HP</span>
                <span>{activeCombat.task.enemyCurrentHp} / {activeCombat.enemy.stats.hp}</span>
              </div>
              <div class="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  class="h-full rounded-full bg-rose-500 transition-[width] duration-100"
                  style={`width: ${activeCombat.enemyHpPercent}%`}
                ></div>
              </div>
            {/if}
          </div>
        {:else}
          <p class="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs text-slate-400">
            {species.name} is currently <span class="font-semibold text-slate-200">Idle</span>.
            Start a Training drill or challenge Wild Goblimon to progress.
          </p>
        {/if}

        <div class="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onclick={() => onNavigate('digimon')}
            class="cursor-pointer rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-200"
          >
            Digimon
          </button>
          <button
            type="button"
            onclick={() => onNavigate('training')}
            class="cursor-pointer rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-200"
          >
            Training
          </button>
          <button
            type="button"
            onclick={() => onNavigate('combat')}
            class="cursor-pointer rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-rose-500/40 hover:text-rose-200"
          >
            Combat
          </button>
          <button
            type="button"
            onclick={() => onNavigate('inventory')}
            class="cursor-pointer rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-200"
          >
            Inventory
          </button>
        </div>
      </section>

      <InventoryPanel {inventory} />
    </div>
  </div>
</div>

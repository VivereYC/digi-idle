<script lang="ts">
  import {
    TRAINING_ACTIONS,
    getItemDefinition,
    type ActiveTask,
    type Stats,
    type TaskSelection,
    type TrainingActionId,
  } from '@game/index';
  import {
    STAT_LABELS,
    clampProgressPercent,
    formatPercent,
    formatSeconds,
  } from '../format';

  const TRAINING_DISPLAY_ORDER: readonly TrainingActionId[] = [
    'hp_training',
    'speed_training',
    'strength_training',
    'defense_training',
  ] as const;

  interface Props {
    activeTask: ActiveTask;
    trainedStats: Stats;
    stageCap: number;
    onSelectTask: (task: TaskSelection) => void;
  }

  let { activeTask, trainedStats, stageCap, onSelectTask }: Props = $props();

  const isIdle = $derived(activeTask.kind === 'idle');

  const drillCards = $derived(
    TRAINING_DISPLAY_ORDER.map((actionId) => {
      const action = TRAINING_ACTIONS[actionId];
      const isActive = activeTask.kind === 'training' && activeTask.actionId === actionId;
      const progressMs = isActive && activeTask.kind === 'training' ? activeTask.progressMs : 0;
      return {
        action,
        isActive,
        progressMs,
        progressPercent: clampProgressPercent(progressMs, action.cycleMs),
        isCapped: trainedStats[action.stat] >= stageCap,
        bonusItemName: getItemDefinition(action.bonusDrop.itemId).name,
      };
    }),
  );
</script>

<section class="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-5 shadow-lg shadow-black/25">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div>
      <h2 class="text-base font-bold tracking-tight text-white">Training Drills</h2>
      <p class="text-xs text-slate-400">
        Switch drills anytime. Loot drops continue even when a stat reaches its stage cap.
      </p>
    </div>

    <button
      type="button"
      onclick={() => onSelectTask('idle')}
      disabled={isIdle}
      class={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
        isIdle
          ? 'cursor-default border-slate-800 bg-slate-800/60 text-slate-500'
          : 'cursor-pointer border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500 hover:bg-slate-700'
      }`}
    >
      {isIdle ? 'Idling' : 'Stop (Idle)'}
    </button>
  </div>

  <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
    {#each drillCards as drill (drill.action.id)}
      <button
        type="button"
        onclick={() => onSelectTask(drill.action.id)}
        class={`group flex flex-col rounded-xl border p-3.5 text-left transition ${
          drill.isActive
            ? 'border-cyan-400/70 bg-cyan-950/35 ring-1 ring-cyan-400/40'
            : 'cursor-pointer border-slate-800 bg-slate-950/70 hover:border-slate-600 hover:bg-slate-900'
        }`}
      >
        <div class="flex w-full items-start justify-between gap-2">
          <div>
            <div class="text-sm font-semibold text-white">{drill.action.name}</div>
            <div class="mt-0.5 text-xs text-slate-400">
              <span class="font-semibold text-cyan-300">
                +{drill.action.statGain} {STAT_LABELS[drill.action.stat]}
              </span>
              <span class="mx-1.5 text-slate-600">•</span>
              <span class="font-mono">{formatSeconds(drill.action.cycleMs)}</span>
            </div>
          </div>

          <div class="flex items-center gap-1.5">
            {#if drill.isCapped}
              <span class="rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                Capped
              </span>
            {/if}
            {#if drill.isActive}
              <span class="rounded-md bg-cyan-400/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-200">
                Active
              </span>
            {/if}
          </div>
        </div>

        <div class="mt-2 text-[11px] text-slate-400">
          Bonus: {formatPercent(drill.action.bonusDrop.chance)} {drill.bonusItemName}
        </div>

        <div class="mt-3 w-full">
          <div class="mb-1 flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
            <span>{drill.isActive ? 'Progress' : 'Click to start'}</span>
            <span>{formatSeconds(drill.progressMs)} / {formatSeconds(drill.action.cycleMs)}</span>
          </div>
          <div class="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              class={`h-full rounded-full transition-[width] duration-100 ${
                drill.isActive ? 'bg-cyan-400' : 'bg-slate-700'
              }`}
              style={`width: ${drill.progressPercent}%`}
            ></div>
          </div>
        </div>
      </button>
    {/each}
  </div>
</section>

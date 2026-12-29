<script lang="ts">
  import {
    COMBAT_RESPAWN_MS,
    getItemDefinition,
    type ActiveTask,
    type EnemyDefinition,
    type TaskSelection,
  } from '@game/index';
  import {
    clampProgressPercent,
    formatPercent,
    formatSeconds,
  } from '../format';

  interface Props {
    activeTask: ActiveTask;
    speciesName: string;
    currentHp: number;
    maxHp: number;
    playerAttackIntervalMs: number;
    enemy: EnemyDefinition;
    enemyAttackIntervalMs: number;
    onSelectTask: (task: TaskSelection) => void;
  }

  let {
    activeTask,
    speciesName,
    currentHp,
    maxHp,
    playerAttackIntervalMs,
    enemy,
    enemyAttackIntervalMs,
    onSelectTask,
  }: Props = $props();

  const combatTask = $derived(activeTask.kind === 'combat' ? activeTask : null);
  const inCombat = $derived(combatTask !== null);
  const isRespawning = $derived(combatTask?.phase === 'respawning');

  const enemyCurrentHp = $derived(combatTask ? combatTask.enemyCurrentHp : enemy.stats.hp);
  const playerHpPercent = $derived(clampProgressPercent(currentHp, maxHp));
  const enemyHpPercent = $derived(clampProgressPercent(enemyCurrentHp, enemy.stats.hp));

  const playerTimerPercent = $derived(
    combatTask && combatTask.phase === 'fighting'
      ? clampProgressPercent(combatTask.playerAttackTimerMs, playerAttackIntervalMs)
      : 0,
  );
  const enemyTimerPercent = $derived(
    combatTask && combatTask.phase === 'fighting'
      ? clampProgressPercent(combatTask.enemyAttackTimerMs, enemyAttackIntervalMs)
      : 0,
  );

  const respawnElapsedMs = $derived(
    combatTask && combatTask.phase === 'respawning'
      ? COMBAT_RESPAWN_MS - combatTask.respawnRemainingMs
      : 0,
  );
  const respawnPercent = $derived(clampProgressPercent(respawnElapsedMs, COMBAT_RESPAWN_MS));

  const lootEntries = $derived(
    enemy.lootTable.map((drop) => ({
      itemId: drop.itemId,
      name: getItemDefinition(drop.itemId).name,
      quantity: drop.quantity,
      chanceLabel: formatPercent(drop.chance),
    })),
  );
</script>

<section class="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-5 shadow-lg shadow-black/25">
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div>
      <div class="flex items-center gap-2.5">
        <h2 class="text-base font-bold tracking-tight text-white">Auto-Combat — {enemy.name}</h2>
        {#if combatTask}
          <span class="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-300 tabular-nums">
            Wins: {combatTask.wins}
          </span>
        {/if}
      </div>
      <div class="mt-1 flex flex-wrap gap-2 text-xs text-slate-400 font-mono">
        <span>HP {enemy.stats.hp}</span>
        <span>•</span>
        <span>ATK {enemy.stats.atk}</span>
        <span>•</span>
        <span>DEF {enemy.stats.def}</span>
        <span>•</span>
        <span>SPD {enemy.stats.spd}</span>
      </div>
    </div>

    {#if inCombat}
      <button
        type="button"
        onclick={() => onSelectTask('idle')}
        class="cursor-pointer rounded-lg border border-rose-500/50 bg-rose-500/15 px-3.5 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
      >
        Retreat
      </button>
    {:else}
      <button
        type="button"
        onclick={() => onSelectTask(enemy.id)}
        class="cursor-pointer rounded-lg border border-rose-500/60 bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
      >
        Fight {enemy.name}
      </button>
    {/if}
  </div>

  <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
    <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
      <div class="flex items-center justify-between text-xs">
        <span class="font-semibold text-white">{speciesName}</span>
        <span class="font-mono text-emerald-300 tabular-nums">{currentHp} / {maxHp} HP</span>
      </div>
      <div class="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          class="h-full rounded-full bg-emerald-400 transition-[width] duration-100"
          style={`width: ${playerHpPercent}%`}
        ></div>
      </div>

      <div class="mt-3 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
        <span>Attack Timer</span>
        <span class="font-mono">{formatSeconds(playerAttackIntervalMs)} / hit</span>
      </div>
      <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          class="h-full rounded-full bg-sky-400 transition-[width] duration-100"
          style={`width: ${playerTimerPercent}%`}
        ></div>
      </div>
    </div>

    <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
      <div class="flex items-center justify-between text-xs">
        <span class="font-semibold text-rose-200">{enemy.name}</span>
        <span class="font-mono text-rose-300 tabular-nums">{enemyCurrentHp} / {enemy.stats.hp} HP</span>
      </div>
      <div class="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          class="h-full rounded-full bg-rose-500 transition-[width] duration-100"
          style={`width: ${enemyHpPercent}%`}
        ></div>
      </div>

      <div class="mt-3 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
        <span>Attack Timer</span>
        <span class="font-mono">{formatSeconds(enemyAttackIntervalMs)} / hit</span>
      </div>
      <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          class="h-full rounded-full bg-amber-400 transition-[width] duration-100"
          style={`width: ${enemyTimerPercent}%`}
        ></div>
      </div>
    </div>
  </div>

  {#if isRespawning && combatTask}
    <div class="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
      <div class="flex items-center justify-between text-xs text-amber-200 tabular-nums">
        <span class="font-semibold">Victory! Next {enemy.name} respawning...</span>
        <span class="font-mono">{formatSeconds(combatTask.respawnRemainingMs)}</span>
      </div>
      <div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-900">
        <div
          class="h-full rounded-full bg-amber-400 transition-[width] duration-100"
          style={`width: ${respawnPercent}%`}
        ></div>
      </div>
    </div>
  {/if}

  <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
    <span class="font-semibold uppercase tracking-wider text-slate-500">Victory Loot</span>
    <div class="flex flex-wrap gap-2">
      {#each lootEntries as drop (drop.itemId)}
        <span class="rounded-md border border-slate-800 bg-slate-950/80 px-2 py-0.5 text-slate-300">
          {drop.quantity}× {drop.name}
          <span class="ml-1 font-mono text-cyan-300">{drop.chanceLabel}</span>
        </span>
      {/each}
    </div>
  </div>
</section>

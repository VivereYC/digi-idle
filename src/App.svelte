<script lang="ts">
  import { onDestroy } from 'svelte';
  import { createGameController } from '@ui/controller.svelte';
  import CombatPanel from '@ui/components/CombatPanel.svelte';
  import DigimonStatusCard from '@ui/components/DigimonStatusCard.svelte';
  import DigivolutionPanel from '@ui/components/DigivolutionPanel.svelte';
  import InventoryPanel from '@ui/components/InventoryPanel.svelte';
  import OfflineSummaryModal from '@ui/components/OfflineSummaryModal.svelte';
  import SaveManagerPanel from '@ui/components/SaveManagerPanel.svelte';
  import TrainingPanel from '@ui/components/TrainingPanel.svelte';

  const controller = createGameController();

  onDestroy(() => {
    controller.destroy();
  });
</script>

<div class="min-h-dvh pb-12">
  <header class="border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-md">
    <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
      <div class="flex items-center gap-3">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 font-mono text-sm font-black text-cyan-300">
          DI
        </div>
        <div>
          <h1 class="text-base font-bold tracking-tight text-white">digi-idle</h1>
          <p class="text-[11px] text-slate-400">Digital Monster Idle RPG • MVP</p>
        </div>
      </div>

      <div class="text-right text-xs text-slate-400">
        <span class="font-semibold text-slate-200">{controller.species.name}</span>
        <span class="mx-1.5 text-slate-600">•</span>
        <span class="font-mono text-cyan-300 tabular-nums">
          HP {controller.state.currentHp}/{controller.totalStats.hp}
        </span>
      </div>
    </div>
  </header>

  <main class="mx-auto mt-6 max-w-6xl px-4 sm:px-6">
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div class="space-y-5 lg:col-span-5">
        <DigimonStatusCard
          species={controller.species}
          totalStats={controller.totalStats}
          trainedStats={controller.state.trainedStats}
          currentHp={controller.state.currentHp}
          stageCap={controller.stageCap}
          activeTask={controller.state.activeTask}
        />

        <DigivolutionPanel
          species={controller.species}
          options={controller.digivolutionOptions}
          onDigivolve={controller.triggerDigivolve}
        />

        <InventoryPanel inventory={controller.state.inventory} />
      </div>

      <div class="space-y-5 lg:col-span-7">
        <TrainingPanel
          activeTask={controller.state.activeTask}
          trainedStats={controller.state.trainedStats}
          stageCap={controller.stageCap}
          onSelectTask={controller.selectTask}
        />

        <CombatPanel
          activeTask={controller.state.activeTask}
          speciesName={controller.species.name}
          currentHp={controller.state.currentHp}
          maxHp={controller.totalStats.hp}
          playerAttackIntervalMs={controller.playerAttackIntervalMs}
          enemy={controller.enemy}
          enemyAttackIntervalMs={controller.enemyAttackIntervalMs}
          onSelectTask={controller.selectTask}
        />

        <SaveManagerPanel
          saveFeedback={controller.saveFeedback}
          lastSavedAtMs={controller.lastSavedAtMs}
          onExportBase64={controller.exportBase64}
          onExportJson={controller.exportJson}
          onImportSave={controller.importSave}
          onResetGame={controller.resetGame}
        />
      </div>
    </div>
  </main>
</div>

{#if controller.offlineSummary}
  <OfflineSummaryModal
    summary={controller.offlineSummary}
    onDismiss={controller.dismissOfflineSummary}
  />
{/if}

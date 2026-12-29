<script lang="ts">
  import { onDestroy } from 'svelte';
  import { createGameController } from '@ui/controller.svelte';
  import { NAV_ITEMS, type ViewId } from '@ui/navigation';
  import CombatPanel from '@ui/components/CombatPanel.svelte';
  import DigimonStatusCard from '@ui/components/DigimonStatusCard.svelte';
  import DigivolutionPanel from '@ui/components/DigivolutionPanel.svelte';
  import InventoryPanel from '@ui/components/InventoryPanel.svelte';
  import OfflineSummaryModal from '@ui/components/OfflineSummaryModal.svelte';
  import OverviewPanel from '@ui/components/OverviewPanel.svelte';
  import SaveManagerPanel from '@ui/components/SaveManagerPanel.svelte';
  import SidebarNav from '@ui/components/SidebarNav.svelte';
  import TrainingPanel from '@ui/components/TrainingPanel.svelte';

  const controller = createGameController();

  let activeView = $state<ViewId>('overview');

  const activeNavItem = $derived(
    NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0],
  );

  const canDigivolve = $derived(
    controller.digivolutionOptions.some((option) => option.canDigivolve),
  );

  onDestroy(() => {
    controller.destroy();
  });
</script>

<div class="flex min-h-dvh flex-col md:flex-row">
  <SidebarNav
    {activeView}
    onSelectView={(view) => (activeView = view)}
    species={controller.species}
    currentHp={controller.state.currentHp}
    maxHp={controller.totalStats.hp}
    activeTask={controller.state.activeTask}
    {canDigivolve}
  />

  <main class="flex-1 px-4 py-6 sm:px-6 lg:px-8">
    <div class="mx-auto max-w-5xl">
      <header class="mb-5">
        <h2 class="text-xl font-bold tracking-tight text-white">{activeNavItem.label}</h2>
        <p class="mt-0.5 text-xs text-slate-400">{activeNavItem.description}</p>
      </header>

      {#if activeView === 'overview'}
        <OverviewPanel
          species={controller.species}
          totalStats={controller.totalStats}
          trainedStats={controller.state.trainedStats}
          currentHp={controller.state.currentHp}
          stageCap={controller.stageCap}
          activeTask={controller.state.activeTask}
          inventory={controller.state.inventory}
          digivolutionOptions={controller.digivolutionOptions}
          onSelectTask={controller.selectTask}
          onNavigate={(view) => (activeView = view)}
        />
      {:else if activeView === 'digimon'}
        <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div class="lg:col-span-6">
            <DigimonStatusCard
              species={controller.species}
              totalStats={controller.totalStats}
              trainedStats={controller.state.trainedStats}
              currentHp={controller.state.currentHp}
              stageCap={controller.stageCap}
              activeTask={controller.state.activeTask}
            />
          </div>
          <div class="lg:col-span-6">
            <DigivolutionPanel
              species={controller.species}
              options={controller.digivolutionOptions}
              onDigivolve={controller.triggerDigivolve}
            />
          </div>
        </div>
      {:else if activeView === 'inventory'}
        <InventoryPanel inventory={controller.state.inventory} />
      {:else if activeView === 'training'}
        <TrainingPanel
          activeTask={controller.state.activeTask}
          trainedStats={controller.state.trainedStats}
          stageCap={controller.stageCap}
          onSelectTask={controller.selectTask}
        />
      {:else if activeView === 'combat'}
        <CombatPanel
          activeTask={controller.state.activeTask}
          speciesName={controller.species.name}
          currentHp={controller.state.currentHp}
          maxHp={controller.totalStats.hp}
          playerAttackIntervalMs={controller.playerAttackIntervalMs}
          enemy={controller.enemy}
          enemyAttackIntervalMs={controller.enemyAttackIntervalMs}
          combatLog={controller.combatLog}
          onSelectTask={controller.selectTask}
          onClearCombatLog={controller.clearCombatLog}
        />
      {:else if activeView === 'settings'}
        <SaveManagerPanel
          saveFeedback={controller.saveFeedback}
          lastSavedAtMs={controller.lastSavedAtMs}
          onExportBase64={controller.exportBase64}
          onExportJson={controller.exportJson}
          onImportSave={controller.importSave}
          onResetGame={controller.resetGame}
        />
      {/if}
    </div>
  </main>
</div>

{#if controller.offlineSummary}
  <OfflineSummaryModal
    summary={controller.offlineSummary}
    onDismiss={controller.dismissOfflineSummary}
  />
{/if}

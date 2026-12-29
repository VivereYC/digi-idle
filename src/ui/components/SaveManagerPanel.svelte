<script lang="ts">
  import type { SaveFeedback } from '../storage';

  interface Props {
    saveFeedback: SaveFeedback;
    lastSavedAtMs: number | null;
    onExportBase64: () => string;
    onExportJson: () => string;
    onImportSave: (raw: string) => SaveFeedback;
    onResetGame: () => void;
  }

  let {
    saveFeedback,
    lastSavedAtMs,
    onExportBase64,
    onExportJson,
    onImportSave,
    onResetGame,
  }: Props = $props();

  let exportText = $state('');
  let exportFormat = $state<'Base64' | 'JSON' | null>(null);
  let copyStatus = $state<string | null>(null);
  let importText = $state('');
  let confirmingReset = $state(false);

  const formattedSavedTime = $derived(
    lastSavedAtMs !== null ? new Date(lastSavedAtMs).toLocaleTimeString() : 'Not saved yet',
  );

  function handleExportBase64(): void {
    exportText = onExportBase64();
    exportFormat = 'Base64';
    copyStatus = null;
  }

  function handleExportJson(): void {
    exportText = onExportJson();
    exportFormat = 'JSON';
    copyStatus = null;
  }

  async function handleCopy(): Promise<void> {
    if (!exportText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(exportText);
      copyStatus = 'Copied to clipboard.';
    } catch {
      copyStatus = 'Clipboard blocked — select and copy manually.';
    }
  }

  function handleImport(): void {
    const result = onImportSave(importText);
    if (result.kind === 'success') {
      importText = '';
    }
  }

  function handleConfirmReset(): void {
    onResetGame();
    exportText = '';
    exportFormat = null;
    copyStatus = null;
    importText = '';
    confirmingReset = false;
  }
</script>

<section class="rounded-2xl border border-slate-800/90 bg-slate-900/85 p-5 shadow-lg shadow-black/25">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div>
      <h2 class="text-base font-bold tracking-tight text-white">Save Management</h2>
      <p class="text-xs text-slate-400">
        Autosaved to browser storage • Last saved: <span class="font-mono text-slate-300">{formattedSavedTime}</span>
      </p>
    </div>

    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        onclick={handleExportBase64}
        class="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-200"
      >
        Export Base64
      </button>
      <button
        type="button"
        onclick={handleExportJson}
        class="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-200"
      >
        Export JSON
      </button>
    </div>
  </div>

  {#if exportText}
    <div class="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-3">
      <div class="mb-2 flex items-center justify-between gap-2">
        <span class="text-xs font-semibold text-slate-300">{exportFormat} Save Payload</span>
        <div class="flex items-center gap-2">
          {#if copyStatus}
            <span class="text-[11px] text-cyan-300">{copyStatus}</span>
          {/if}
          <button
            type="button"
            onclick={handleCopy}
            class="cursor-pointer rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
          >
            Copy
          </button>
        </div>
      </div>
      <textarea
        readonly
        rows="3"
        value={exportText}
        aria-label="Exported save payload"
        class="w-full resize-y rounded-lg border border-slate-800 bg-slate-900 p-2 font-mono text-[11px] text-slate-200 focus:border-cyan-400 focus:outline-none"
      ></textarea>
    </div>
  {/if}

  <div class="mt-4">
    <label for="save-import-input" class="block text-xs font-semibold text-slate-300">
      Import Save (Base64 or JSON)
    </label>
    <textarea
      id="save-import-input"
      rows="3"
      bind:value={importText}
      placeholder="Paste a Base64 or JSON save string..."
      class="mt-1.5 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
    ></textarea>

    <div class="mt-2.5 flex flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        onclick={handleImport}
        class="cursor-pointer rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
      >
        Import Save
      </button>

      {#if confirmingReset}
        <div class="flex items-center gap-2">
          <span class="text-xs text-rose-300">Erase current progress?</span>
          <button
            type="button"
            onclick={handleConfirmReset}
            class="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
          >
            Confirm Reset
          </button>
          <button
            type="button"
            onclick={() => (confirmingReset = false)}
            class="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-700"
          >
            Cancel
          </button>
        </div>
      {:else}
        <button
          type="button"
          onclick={() => (confirmingReset = true)}
          class="cursor-pointer rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
        >
          Reset Save
        </button>
      {/if}
    </div>
  </div>

  {#if saveFeedback.kind !== 'idle'}
    <div
      class={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
        saveFeedback.kind === 'success'
          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
          : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
      }`}
      role="status"
    >
      <div class="font-semibold">{saveFeedback.message}</div>
      {#if saveFeedback.details && saveFeedback.details.length > 0}
        <ul class="mt-1.5 list-disc space-y-0.5 pl-4 font-mono text-[11px] text-rose-200/90">
          {#each saveFeedback.details as detail (detail)}
            <li>{detail}</li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</section>

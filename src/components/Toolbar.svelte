<script lang="ts">
  import {
    app, autoPack, clearWeek, commit, createPlan, deletePlan, duplicatePlan, exportJSON, getPlan, history,
    importJSON, redo, renamePlan, switchPlan, ui, undo,
  } from '../lib/store.svelte';
  import { exportPNG } from '../lib/png';
  import { currentABWeek, download } from '../lib/utils';
  import Icon from './Icon.svelte';

  const plan = $derived(getPlan());
  const s = $derived(plan.settings);
  let menu = $state<null | 'plans' | 'more'>(null);
  let menuPos = $state({ x: 0, y: 0 });
  let renaming = $state(false);
  let fileEl: HTMLInputElement | undefined = $state();
  const curAB = $derived(currentABWeek(app.aWeekParity));

  function open(which: 'plans' | 'more', e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menuPos = { x: which === 'more' ? r.right - 220 : r.left, y: r.bottom + 4 };
    menu = menu === which ? null : which;
  }
  const run = (fn: () => void) => () => {
    menu = null;
    fn();
  };

  function setDays(d: 5 | 7) {
    if (s.days !== d) commit(() => (s.days = d));
  }
  function cycleTheme() {
    app.theme = app.theme === 'system' ? 'light' : app.theme === 'light' ? 'dark' : 'system';
  }
  async function onFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) importJSON(await f.text());
    (e.target as HTMLInputElement).value = '';
  }
  const stamp = () => new Date().toISOString().slice(0, 10);
</script>

<header class="tb no-print">
  <div class="logo" title="Weektris">
    <span class="mark"><i></i><i></i><i></i><i></i></span>
    <span class="word">Weektris</span>
  </div>

  {#if renaming}
    <!-- svelte-ignore a11y_autofocus -->
    <input
      class="rename"
      value={plan.name}
      autofocus
      onblur={(e) => (renamePlan((e.target as HTMLInputElement).value), (renaming = false))}
      onkeydown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') renaming = false;
      }}
    />
  {:else}
    <button class="btn plan" onclick={(e) => open('plans', e)} ondblclick={() => ((renaming = true), (menu = null))} title="Plans (double-click to rename)">
      <span class="pn">{plan.name}</span>
      <Icon name="chev" size={13} />
    </button>
  {/if}

  <div class="divider"></div>

  <div class="seg" title="Days shown (5 / 7)">
    <button class:on={s.days === 5} onclick={() => setDays(5)}>Mon–Fri</button>
    <button class:on={s.days === 7} onclick={() => setDays(7)}>Full week</button>
  </div>

  {#if s.abEnabled}
    <div class="seg ab" title="Switch between week A and B (W)">
      {#each ['A', 'B'] as const as w}
        <button class:on={app.viewWeek === w} onclick={() => (app.viewWeek = w)}>
          Week {w}
          {#if curAB === w}<span class="nowdot" title="This is the current calendar week"></span>{/if}
        </button>
      {/each}
    </div>
  {/if}

  <div class="spacer"></div>

  <button class="btn" onclick={autoPack} title="Auto-pack: fill free slots with unplaced items (P)">
    <Icon name="pack" /> Auto-pack
  </button>
  <button class="btn icon" onclick={clearWeek} title="Clear all blocks from this week"><Icon name="eraser" /></button>
  <div class="divider"></div>
  <button class="btn icon" onclick={undo} disabled={!history.canUndo} title="Undo (⌘Z)"><Icon name="undo" /></button>
  <button class="btn icon" onclick={redo} disabled={!history.canRedo} title="Redo (⇧⌘Z)"><Icon name="redo" /></button>
  <div class="divider"></div>
  <button class="btn icon" class:active={app.showSummary} onclick={() => (app.showSummary = !app.showSummary)} title="Hours summary (S)">
    <Icon name="chart" />
  </button>
  <button class="btn icon" onclick={cycleTheme} title="Theme: {app.theme}">
    <Icon name={app.theme === 'dark' ? 'moon' : app.theme === 'light' ? 'sun' : 'monitor'} />
  </button>
  <button class="btn icon" onclick={(e) => open('more', e)} title="More"><Icon name="more" /></button>
</header>

<input type="file" accept=".json,application/json" bind:this={fileEl} onchange={onFile} hidden />

{#if menu}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="bd" onpointerdown={() => (menu = null)}></div>
  <div class="menu" style:left="{menuPos.x}px" style:top="{menuPos.y}px" style:min-width="220px">
    {#if menu === 'plans'}
      <div class="label">Plans</div>
      {#each app.plans as p (p.id)}
        <div class="prow">
          <button class="mi" class:on={p.id === app.activePlanId} onclick={run(() => switchPlan(p.id))}>
            {#if p.id === app.activePlanId}<Icon name="check" size={13} />{:else}<span style="width:13px"></span>{/if}
            {p.name}
            <span class="cnt">{p.items.length}</span>
          </button>
          {#if app.plans.length > 1}
            <button
              class="del"
              title="Delete plan"
              onclick={() => confirm(`Delete plan “${p.name}”? You can undo this.`) && deletePlan(p.id)}><Icon name="x" size={12} /></button>
          {/if}
        </div>
      {/each}
      <div class="sep"></div>
      <button class="mi" onclick={run(() => createPlan())}><Icon name="plus" size={14} /> New plan</button>
      <button class="mi" onclick={run(duplicatePlan)}><Icon name="copy" size={14} /> Duplicate this plan</button>
      <button class="mi" onclick={run(() => (renaming = true))}><Icon name="edit" size={14} /> Rename…</button>
    {:else}
      <button class="mi" onclick={run(() => download(`weektris-${plan.name.replace(/[^\w-]+/g, '_')}-${stamp()}.json`, exportJSON(false)))}>
        <Icon name="download" size={14} /> Export this plan (JSON)
      </button>
      <button class="mi" onclick={run(() => download(`weektris-all-${stamp()}.json`, exportJSON(true)))}>
        <Icon name="download" size={14} /> Export all plans (JSON)
      </button>
      <button class="mi" onclick={run(() => fileEl?.click())}><Icon name="upload" size={14} /> Import JSON…</button>
      <div class="sep"></div>
      <button class="mi" onclick={run(exportPNG)}><Icon name="image" size={14} /> Save as PNG</button>
      <button class="mi" onclick={run(() => setTimeout(() => window.print(), 50))}><Icon name="print" size={14} /> Print <span class="kbd">⌘P</span></button>
      <div class="sep"></div>
      <button class="mi" onclick={run(() => (ui.modal = 'settings'))}><Icon name="gear" size={14} /> Settings</button>
      <button class="mi" onclick={run(() => (ui.modal = 'help'))}><Icon name="help" size={14} /> Shortcuts & tips <span class="kbd">?</span></button>
    {/if}
  </div>
{/if}

<style>
  .tb {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 42px;
    padding: 0 8px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
  }
  .logo {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 6px 0 2px;
    font-weight: 800;
    letter-spacing: -0.02em;
    font-size: 14px;
  }
  .mark {
    display: grid;
    grid-template-columns: 7px 7px;
    gap: 2px;
  }
  .mark i {
    width: 7px;
    height: 7px;
    border-radius: 2px;
  }
  .mark i:nth-child(1) {
    background: #6366f1;
  }
  .mark i:nth-child(2) {
    background: #10b981;
  }
  .mark i:nth-child(3) {
    background: #f59e0b;
  }
  .mark i:nth-child(4) {
    background: #ef4444;
  }
  .plan {
    font-weight: 600;
    max-width: 220px;
  }
  .pn {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .rename {
    height: 28px;
    width: 200px;
    font-weight: 600;
  }
  .divider {
    width: 1px;
    height: 18px;
    background: var(--border);
    margin: 0 4px;
  }
  .spacer {
    flex: 1;
  }
  .ab {
    margin-left: 6px;
  }
  .nowdot {
    position: absolute;
    top: 3px;
    right: 3px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #10b981;
  }
  .btn.active {
    color: var(--accent);
    background: var(--accent-soft);
  }
  .bd {
    position: fixed;
    inset: 0;
    z-index: 59;
  }
  .prow {
    display: flex;
    align-items: center;
  }
  .prow .mi {
    flex: 1;
  }
  .cnt {
    margin-left: auto;
    color: var(--faint);
    font-size: 11px;
    font-weight: 400;
  }
  .del {
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 5px;
    color: var(--faint);
    opacity: 0;
  }
  .prow:hover .del {
    opacity: 1;
  }
  .del:hover {
    color: var(--danger);
    background: var(--hover);
  }
</style>

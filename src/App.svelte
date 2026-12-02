<script lang="ts">
  import {
    app, autoPack, commit, duplicatePlacement, getPlan, initWeek, itemById, placementById, redo,
    removePlacement, ui, undo, updatePlacement,
  } from './lib/store.svelte';
  import { clamp, colorHex, fmtDur, pLen } from './lib/utils';
  import Toolbar from './components/Toolbar.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import Grid from './components/Grid.svelte';
  import Summary from './components/Summary.svelte';
  import ItemEditor from './components/ItemEditor.svelte';
  import ContextMenu from './components/ContextMenu.svelte';
  import Modal from './components/Modal.svelte';

  initWeek();

  // ── theme ──
  let sysDark = $state(window.matchMedia('(prefers-color-scheme: dark)').matches);
  $effect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const fn = (e: MediaQueryListEvent) => (sysDark = e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  });
  $effect(() => {
    const dark = app.theme === 'dark' || (app.theme === 'system' && sysDark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  });
  $effect(() => {
    document.title = `${getPlan().name} · Weektris`;
  });

  // ── keyboard ──
  function onKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;
    const mod = e.metaKey || e.ctrlKey;

    if (mod && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y' && !typing) {
      e.preventDefault();
      redo();
      return;
    }
    if (typing || mod || e.altKey) return;

    if (e.key === 'Escape') {
      if (ui.modal) ui.modal = null;
      else if (ui.ctx) ui.ctx = null;
      else if (ui.editor) ui.editor = null;
      else if (ui.create) ui.create = null;
      else ui.selectedId = null;
      return;
    }
    if (ui.modal || ui.editor || ui.create) return;

    const plan = getPlan();
    const s = plan.settings;
    const sel = ui.selectedId ? placementById(ui.selectedId) : undefined;

    switch (e.key) {
      case 'n':
      case 'N':
      case '/':
        e.preventDefault();
        ui.quickFocus++;
        return;
      case '?':
        ui.modal = 'help';
        return;
      case 'p':
      case 'P':
        autoPack();
        return;
      case 's':
      case 'S':
        app.showSummary = !app.showSummary;
        return;
      case 't':
      case 'T':
        app.theme = app.theme === 'system' ? 'light' : app.theme === 'light' ? 'dark' : 'system';
        return;
      case 'w':
      case 'W':
        if (s.abEnabled) app.viewWeek = app.viewWeek === 'A' ? 'B' : 'A';
        return;
      case '5':
      case '7':
        if (s.days !== +e.key) commit(() => (s.days = +e.key as 5 | 7));
        return;
    }

    if (!sel) return;
    const it = itemById(sel.itemId);
    const len = pLen(sel, it);
    const lo = s.startHour * 2;
    const hi = s.endHour * 2;
    switch (e.key) {
      case 'Delete':
      case 'Backspace':
        removePlacement(sel.id);
        break;
      case 'd':
      case 'D':
        duplicatePlacement(sel.id);
        break;
      case 'Enter': {
        const el = document.querySelector('.block.sel');
        const r = el?.getBoundingClientRect();
        if (it) ui.editor = { itemId: it.id, x: (r?.right ?? 300) + 8, y: r?.top ?? 100 };
        break;
      }
      case 'ArrowUp':
        if (e.shiftKey) len > 1 && updatePlacement(sel.id, { len: len - 1 });
        else updatePlacement(sel.id, { start: clamp(sel.start - 1, lo, hi - len) });
        break;
      case 'ArrowDown':
        if (e.shiftKey) sel.start + len < hi && updatePlacement(sel.id, { len: len + 1 });
        else updatePlacement(sel.id, { start: clamp(sel.start + 1, lo, hi - len) });
        break;
      case 'ArrowLeft':
        updatePlacement(sel.id, { day: clamp(sel.day - 1, 0, s.days - 1) });
        break;
      case 'ArrowRight':
        updatePlacement(sel.id, { day: clamp(sel.day + 1, 0, s.days - 1) });
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  const dragItem = $derived(ui.drag?.itemId ? itemById(ui.drag.itemId) : undefined);
  const showChip = $derived(ui.drag && (ui.drag.kind === 'new' || ui.drag.kind === 'move') && !ui.drag.target && !ui.drag.overTrash);
</script>

<svelte:window onkeydown={onKey} />

<div class="app" class:with-sum={app.showSummary}>
  <div class="top"><Toolbar /></div>
  <div class="left no-print"><Sidebar /></div>
  <main class="main"><Grid /></main>
  {#if app.showSummary}<div class="right no-print"><Summary /></div>{/if}
</div>

{#if showChip && dragItem && ui.drag}
  <div class="chip" style:--c={colorHex(dragItem.color)} style:transform="translate({ui.drag.x + 10}px, {ui.drag.y - 12}px)">
    <span class="sw"></span>{dragItem.name}<span class="d">{fmtDur(ui.drag.len)}</span>
  </div>
{/if}

{#if ui.editor}
  {#key ui.editor.itemId}
    <ItemEditor itemId={ui.editor.itemId} x={ui.editor.x} y={ui.editor.y} />
  {/key}
{/if}
{#if ui.ctx}
  <ContextMenu placementId={ui.ctx.placementId} x={ui.ctx.x} y={ui.ctx.y} />
{/if}
{#if ui.modal}<Modal />{/if}

{#if ui.toast}
  {#key ui.toast.id}
    <div class="toast">{ui.toast.msg}</div>
  {/key}
{/if}

<style>
  .app {
    display: grid;
    grid-template-columns: 256px 1fr;
    grid-template-rows: auto 1fr;
    grid-template-areas: 'top top' 'left main';
    height: 100vh;
    min-width: 900px;
  }
  .app.with-sum {
    grid-template-columns: 256px 1fr 230px;
    grid-template-areas: 'top top top' 'left main right';
  }
  .top {
    grid-area: top;
  }
  .left {
    grid-area: left;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .left > :global(*) {
    flex: 1;
  }
  .main {
    grid-area: main;
    min-height: 0;
    min-width: 0;
  }
  .right {
    grid-area: right;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .right > :global(*) {
    flex: 1;
  }
  .chip {
    position: fixed;
    left: 0;
    top: 0;
    z-index: 100;
    pointer-events: none;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 5px 10px 5px 6px;
    border-radius: 7px;
    background: var(--panel);
    box-shadow: var(--shadow-lift);
    font-weight: 600;
    white-space: nowrap;
    animation: lift 0.15s cubic-bezier(0.2, 0.9, 0.3, 1.3);
  }
  @keyframes lift {
    from {
      scale: 0.85;
      opacity: 0;
    }
  }
  .chip .sw {
    width: 8px;
    height: 16px;
    border-radius: 3px;
    background: var(--c);
  }
  .chip .d {
    color: var(--muted);
    font-weight: 500;
    font-size: 11px;
  }
  .toast {
    position: fixed;
    bottom: 18px;
    left: 50%;
    translate: -50% 0;
    z-index: 90;
    background: var(--text);
    color: var(--bg);
    padding: 7px 14px;
    border-radius: 8px;
    font-weight: 500;
    box-shadow: var(--shadow);
    animation: toast 0.2s cubic-bezier(0.2, 0.9, 0.3, 1.3);
    pointer-events: none;
  }
  @keyframes toast {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  @media print {
    .app,
    .app.with-sum {
      display: block;
      height: auto;
      min-width: 0;
    }
  }
</style>

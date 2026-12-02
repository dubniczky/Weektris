<script lang="ts">
  import { app, getPlan, itemById, ui, viewWeek, visiblePlacements } from '../lib/store.svelte';
  import { arm, registerGrid } from '../lib/drag.svelte';
  import { DAY_SHORT, clamp, colorHex, currentABWeek, fmtHours, fmtSlot, layoutDay, pLen, todayIndex } from '../lib/utils';
  import type { Item, Placement } from '../lib/types';
  import CreatePopup from './CreatePopup.svelte';

  const plan = $derived(getPlan());
  const s = $derived(plan.settings);
  const lo = $derived(s.startHour * 2);
  const hi = $derived(s.endHour * 2);
  const rows = $derived(hi - lo);

  let bodyEl: HTMLDivElement | undefined = $state();
  let colsEl: HTMLDivElement | undefined = $state();
  let bodyH = $state(600);
  const rowH = $derived(Math.max(14, Math.floor(((bodyH - 2) / rows) * 4) / 4));

  $effect(() => {
    if (!bodyEl) return;
    const ro = new ResizeObserver(() => (bodyH = bodyEl!.clientHeight));
    ro.observe(bodyEl);
    return () => ro.disconnect();
  });

  function posAt(y: number) {
    const r = colsEl!.getBoundingClientRect();
    return (y - r.top) / rowH + lo;
  }

  registerGrid((x, y) => {
    if (!colsEl) return null;
    const r = colsEl.getBoundingClientRect();
    const b = bodyEl!.getBoundingClientRect();
    const colW = r.width / s.days;
    const day = clamp(Math.floor((x - r.left) / colW), 0, s.days - 1);
    const pos = clamp(posAt(y), lo, hi);
    const inside = x >= r.left && x <= r.right && y >= b.top - 30 && y <= b.bottom + 30;
    return { day, pos, inside };
  });

  // ── clock ──
  let now = $state(new Date());
  $effect(() => {
    const t = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(t);
  });
  const isCurrentWeek = $derived(!s.abEnabled || currentABWeek(app.aWeekParity, now) === viewWeek());
  const today = $derived(isCurrentWeek ? todayIndex(now) : -1);
  const nowPos = $derived((now.getHours() * 60 + now.getMinutes()) / 30);

  // ── blocks ──
  interface RB {
    p: Placement;
    item: Item;
    day: number;
    start: number;
    len: number;
    col: number;
    cols: number;
    lifted: boolean;
    trashing: boolean;
  }

  const blocks = $derived.by(() => {
    const d = ui.drag;
    const eff: RB[] = [];
    for (const p of visiblePlacements()) {
      const item = itemById(p.itemId);
      if (!item) continue;
      let { day, start } = p;
      let len = pLen(p, item);
      let lifted = false;
      let trashing = false;
      if (d && d.placementId === p.id) {
        if (d.kind === 'move' && !d.copy) {
          trashing = d.overTrash;
          if (d.target) ({ day, start } = d.target), (lifted = true);
        } else if (d.kind.startsWith('resize') && d.target) ({ start, len } = d.target);
      }
      eff.push({ p, item, day, start, len, col: 0, cols: 1, lifted, trashing });
    }
    for (let day = 0; day < s.days; day++) {
      const inDay = eff.filter((b) => b.day === day && !b.lifted);
      const lay = layoutDay(inDay.map((b) => ({ id: b.p.id, start: b.start, end: b.start + b.len })));
      for (const b of inDay) {
        const l = lay.get(b.p.id)!;
        b.col = l.col;
        b.cols = l.cols;
      }
    }
    return eff;
  });

  const hiddenCount = $derived(blocks.filter((b) => b.start + b.len <= lo || b.start >= hi).length);

  const ghost = $derived.by(() => {
    const d = ui.drag;
    if (!d?.target) return null;
    if (d.kind === 'new' || (d.kind === 'move' && d.copy)) {
      const item = d.itemId ? itemById(d.itemId) : undefined;
      return item ? { ...d.target, item } : null;
    }
    return null;
  });

  const dayHours = $derived(
    Array.from({ length: s.days }, (_, d) => blocks.filter((b) => b.p.day === d).reduce((a, b) => a + pLen(b.p, b.item), 0)),
  );

  const conflictIds = $derived.by(() => {
    const set = new Set<string>();
    for (const b of blocks) if (b.cols > 1) set.add(b.p.id);
    return set;
  });

  // ── interactions ──
  function blockDown(e: PointerEvent, b: RB) {
    if (e.button !== 0) return;
    e.stopPropagation();
    ui.selectedId = b.p.id;
    ui.create = null;
    const grabOffset = clamp(Math.floor(posAt(e.clientY)) - b.start, 0, b.len - 1);
    arm(e, { kind: 'move', placementId: b.p.id, itemId: b.item.id, grabOffset, len: b.len });
  }

  function handleDown(e: PointerEvent, b: RB, edge: 'top' | 'bottom') {
    if (e.button !== 0) return;
    e.stopPropagation();
    ui.selectedId = b.p.id;
    arm(e, { kind: edge === 'top' ? 'resize-top' : 'resize-bottom', placementId: b.p.id, grabOffset: 0, len: b.len });
  }

  function colDown(e: PointerEvent, day: number) {
    if (e.button !== 0) return;
    const slot = clamp(Math.floor(posAt(e.clientY)), lo, hi - 1);
    arm(e, { kind: 'create', grabOffset: 0, len: 1, anchor: { day, slot } }, () => {
      ui.selectedId = null;
      ui.create = null;
    });
  }

  function colDbl(e: MouseEvent, day: number) {
    const slot = clamp(Math.floor(posAt(e.clientY)), lo, hi - 2);
    ui.create = { day, start: slot, len: 2 };
  }

  function openEditor(e: MouseEvent, b: RB) {
    ui.editor = { itemId: b.item.id, x: e.clientX + 8, y: e.clientY - 20 };
  }

  function ctx(e: MouseEvent, b: RB) {
    e.preventDefault();
    ui.selectedId = b.p.id;
    ui.ctx = { placementId: b.p.id, x: e.clientX, y: e.clientY };
  }

  const createRect = $derived.by(() => {
    const c = ui.create;
    if (!c || !colsEl) return null;
    void bodyH;
    const r = colsEl.getBoundingClientRect();
    const colW = r.width / s.days;
    const top = r.top + (c.start - lo) * rowH;
    const bottom = top + c.len * rowH;
    return { x: r.left + c.day * colW, w: colW, top, bottom };
  });

  const selBox = $derived(ui.drag?.kind === 'create' ? ui.drag.target : ui.create);
</script>

<div class="grid" style:--rowh="{rowH}px" style:--days={s.days}>
  <div class="head">
    <div class="corner">
      {#if s.abEnabled}<span class="wk">W{viewWeek()}</span>{/if}
    </div>
    {#each { length: s.days } as _, d}
      <div class="dh" class:today={d === today} class:weekend={d >= 5}>
        <span class="dn">{DAY_SHORT[d]}</span>
        {#if dayHours[d]}<span class="dhrs">{fmtHours(dayHours[d])}</span>{/if}
      </div>
    {/each}
  </div>

  <div class="body" bind:this={bodyEl} onscroll={() => (ui.create = null)}>
    <div class="inner" style:height="calc(var(--rowh) * {rows})">
      <div class="times">
        {#each { length: rows / 2 } as _, i}
          <div class="tl" style:top="calc(var(--rowh) * {i * 2})">{fmtSlot(lo + i * 2, app.clock24)}</div>
        {/each}
      </div>
      <div class="cols" bind:this={colsEl}>
        {#each { length: s.days } as _, d}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            class="col"
            class:today={d === today}
            class:weekend={d >= 5}
            onpointerdown={(e) => colDown(e, d)}
            ondblclick={(e) => colDbl(e, d)}
          >
            {#if selBox && selBox.day === d}
              <div class="selbox" style:top="calc(var(--rowh) * {selBox.start - lo})" style:height="calc(var(--rowh) * {selBox.len} - 1px)">
                <span>{fmtSlot(selBox.start, app.clock24)}–{fmtSlot(selBox.start + selBox.len, app.clock24)}</span>
              </div>
            {/if}

            {#each blocks.filter((b) => b.day === d) as b (b.p.id)}
              {@const top = Math.max(b.start, lo)}
              {@const bot = Math.min(b.start + b.len, hi)}
              {#if bot > top}
                {@const px = (bot - top) * rowH}
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div
                  class="block"
                  class:sel={ui.selectedId === b.p.id}
                  class:lifted={b.lifted}
                  class:trashing={b.trashing}
                  class:resizing={ui.drag?.placementId === b.p.id && ui.drag.kind.startsWith('resize')}
                  class:conflict={conflictIds.has(b.p.id)}
                  class:tiny={px < 22}
                  class:clipped-top={b.start < lo}
                  class:clipped-bot={b.start + b.len > hi}
                  style:--c={colorHex(b.item.color)}
                  style:top="calc(var(--rowh) * {top - lo} + 1px)"
                  style:height="calc(var(--rowh) * {bot - top} - 2px)"
                  style:left="calc({(b.col / b.cols) * 100}% + 2px)"
                  style:width="calc({100 / b.cols}% - 4px)"
                  onpointerdown={(e) => blockDown(e, b)}
                  ondblclick={(e) => (e.stopPropagation(), openEditor(e, b))}
                  oncontextmenu={(e) => ctx(e, b)}
                  title={b.item.notes || undefined}
                >
                  <div class="h-top" onpointerdown={(e) => handleDown(e, b, 'top')}></div>
                  <div class="txt" class:one={px < 34}>
                    <span class="nm">{b.item.name}</span>
                    <span class="tm">
                      {fmtSlot(b.start, app.clock24)}–{fmtSlot(b.start + b.len, app.clock24)}
                    </span>
                  </div>
                  {#if s.abEnabled && b.p.week !== 'AB'}<span class="wb">{b.p.week}</span>{/if}
                  <div class="h-bot" onpointerdown={(e) => handleDown(e, b, 'bottom')}></div>
                </div>
              {/if}
            {/each}

            {#if ghost && ghost.day === d}
              <div
                class="block ghost"
                style:--c={colorHex(ghost.item.color)}
                style:top="calc(var(--rowh) * {ghost.start - lo} + 1px)"
                style:height="calc(var(--rowh) * {ghost.len} - 2px)"
              >
                <div class="txt" class:one={ghost.len * rowH < 34}>
                  <span class="nm">{ghost.item.name}</span>
                  <span class="tm">{fmtSlot(ghost.start, app.clock24)}–{fmtSlot(ghost.start + ghost.len, app.clock24)}</span>
                </div>
              </div>
            {/if}

            {#if d === today && nowPos >= lo && nowPos <= hi}
              <div class="now" style:top="calc(var(--rowh) * {nowPos - lo})"></div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  </div>
  {#if hiddenCount}
    <div class="hidden-note no-print">{hiddenCount} block{hiddenCount > 1 ? 's' : ''} outside visible hours</div>
  {/if}
</div>

{#if ui.create && createRect}
  <CreatePopup sel={ui.create} rect={createRect} />
{/if}

<style>
  .grid {
    --gutter: 44px;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    height: 100%;
    background: var(--panel);
    position: relative;
  }
  .head {
    display: grid;
    grid-template-columns: var(--gutter) repeat(var(--days), 1fr);
    border-bottom: 1px solid var(--border);
    flex: none;
    padding-right: var(--sbw, 0px);
  }
  .corner {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .wk {
    font-size: 10px;
    font-weight: 700;
    color: var(--accent);
    background: var(--accent-soft);
    padding: 1px 5px;
    border-radius: 4px;
  }
  .dh {
    display: flex;
    align-items: baseline;
    gap: 6px;
    padding: 6px 8px;
    border-left: 1px solid var(--border);
    font-weight: 600;
    font-size: 12px;
  }
  .dn {
    flex: none;
    white-space: nowrap;
  }
  .dh.weekend .dn {
    color: var(--muted);
  }
  .dh.today .dn {
    color: var(--accent);
  }
  .dh.today .dn::after {
    content: '';
    display: inline-block;
    width: 5px;
    height: 5px;
    margin-left: 5px;
    vertical-align: middle;
    border-radius: 50%;
    background: var(--accent);
  }
  .dhrs {
    margin-left: auto;
    color: var(--faint);
    font-weight: 500;
    font-size: 11px;
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    position: relative;
  }
  .inner {
    position: relative;
    display: grid;
    grid-template-columns: var(--gutter) 1fr;
  }
  .times {
    position: relative;
  }
  .tl {
    position: absolute;
    right: 6px;
    font-size: 10px;
    color: var(--faint);
    transform: translateY(1px);
    font-variant-numeric: tabular-nums;
  }
  .cols {
    display: grid;
    grid-template-columns: repeat(var(--days), 1fr);
    position: relative;
  }
  .col {
    position: relative;
    border-left: 1px solid var(--border);
    background-image:
      linear-gradient(to bottom, var(--line-hour) 1px, transparent 1px),
      linear-gradient(to bottom, var(--line-half) 1px, transparent 1px);
    background-size:
      100% calc(var(--rowh) * 2),
      100% var(--rowh);
    cursor: crosshair;
  }
  .col.weekend {
    background-color: color-mix(in oklab, var(--panel-2) 45%, transparent);
  }
  .col.today {
    background-color: var(--today);
  }

  .selbox {
    position: absolute;
    left: 2px;
    right: 2px;
    border-radius: 5px;
    background: var(--accent-soft);
    border: 1.5px dashed var(--accent);
    pointer-events: none;
    font-size: 10.5px;
    color: var(--accent);
    font-weight: 600;
    padding: 2px 5px;
    overflow: hidden;
    z-index: 3;
  }

  .block {
    position: absolute;
    border-radius: 5px;
    background: color-mix(in oklab, var(--c) var(--block-mix), var(--panel));
    color: color-mix(in oklab, var(--c) var(--block-text-mix), var(--text));
    box-shadow: inset 3px 0 0 var(--c);
    padding: 0 4px 0 8px;
    overflow: hidden;
    cursor: grab;
    z-index: 2;
    transition:
      top 0.14s cubic-bezier(0.2, 0.8, 0.2, 1),
      height 0.14s cubic-bezier(0.2, 0.8, 0.2, 1),
      left 0.14s cubic-bezier(0.2, 0.8, 0.2, 1),
      width 0.14s cubic-bezier(0.2, 0.8, 0.2, 1),
      box-shadow 0.12s,
      transform 0.12s,
      opacity 0.12s;
    animation: drop-in 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.3);
    touch-action: none;
  }
  @keyframes drop-in {
    from {
      transform: scale(0.94);
      opacity: 0.4;
    }
  }
  .block:hover {
    box-shadow:
      inset 3px 0 0 var(--c),
      0 0 0 1px color-mix(in oklab, var(--c) 50%, transparent);
  }
  .block.sel {
    box-shadow:
      inset 3px 0 0 var(--c),
      0 0 0 2px var(--c),
      0 4px 12px color-mix(in oklab, var(--c) 30%, transparent);
    z-index: 4;
  }
  .block.conflict:not(.sel) {
    box-shadow:
      inset 3px 0 0 var(--c),
      0 0 0 1px color-mix(in oklab, var(--danger) 45%, transparent);
  }
  .block.lifted {
    z-index: 10;
    transform: scale(1.02);
    box-shadow:
      inset 3px 0 0 var(--c),
      0 0 0 2px var(--c),
      var(--shadow-lift);
    transition:
      top 0.07s ease-out,
      left 0.07s ease-out,
      transform 0.12s,
      box-shadow 0.12s;
    left: 2px !important;
    width: calc(100% - 4px) !important;
  }
  .block.trashing {
    opacity: 0.3;
    filter: grayscale(1);
  }
  .block.resizing {
    z-index: 10;
    transition: none;
  }
  .block.ghost {
    left: 2px;
    width: calc(100% - 4px);
    background: color-mix(in oklab, var(--c) 12%, transparent);
    outline: 1.5px dashed var(--c);
    outline-offset: -1.5px;
    box-shadow: none;
    pointer-events: none;
    z-index: 9;
    animation: none;
    transition:
      top 0.07s ease-out,
      height 0.07s ease-out;
  }
  .block.clipped-top {
    border-top-left-radius: 0;
    border-top-right-radius: 0;
    border-top: 2px dotted var(--c);
  }
  .block.clipped-bot {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
    border-bottom: 2px dotted var(--c);
  }

  .txt {
    display: flex;
    flex-direction: column;
    padding-top: 2px;
    min-width: 0;
    pointer-events: none;
  }
  .txt.one {
    flex-direction: row;
    align-items: baseline;
    gap: 5px;
    padding-top: 0;
    line-height: calc(var(--rowh) - 2px);
  }
  .block.tiny .txt.one {
    line-height: 1;
    padding-top: 1px;
  }
  .nm {
    font-weight: 600;
    font-size: 11.5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    flex-shrink: 1;
  }
  .tm {
    font-size: 10.5px;
    opacity: 0.75;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .txt.one .tm {
    flex-shrink: 100;
  }
  .wb {
    position: absolute;
    right: 3px;
    top: 2px;
    font-size: 9px;
    font-weight: 800;
    padding: 0 3px;
    border-radius: 3px;
    background: color-mix(in oklab, var(--c) 30%, var(--panel));
    pointer-events: none;
  }
  .h-top,
  .h-bot {
    position: absolute;
    left: 0;
    right: 0;
    height: 6px;
    cursor: ns-resize;
    z-index: 2;
  }
  .h-top {
    top: 0;
  }
  .h-bot {
    bottom: 0;
  }
  .block.tiny .h-top {
    height: 3px;
  }
  .block.tiny .h-bot {
    height: 4px;
  }
  .block.sel .h-bot::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: 1px;
    width: 16px;
    margin-left: -8px;
    height: 2px;
    border-radius: 2px;
    background: var(--c);
    opacity: 0.7;
  }

  .now {
    position: absolute;
    left: -1px;
    right: 0;
    height: 2px;
    background: var(--danger);
    z-index: 8;
    pointer-events: none;
  }
  .now::before {
    content: '';
    position: absolute;
    left: -4px;
    top: -3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--danger);
  }
  .hidden-note {
    position: absolute;
    bottom: 6px;
    right: 10px;
    font-size: 11px;
    color: var(--muted);
    background: var(--panel-2);
    border: 1px solid var(--border);
    padding: 2px 8px;
    border-radius: 10px;
    z-index: 20;
  }

  @media print {
    .grid {
      --rowh: 15px !important;
      height: auto;
    }
    .body {
      overflow: visible;
    }
    .now {
      display: none;
    }
    .block {
      animation: none;
      break-inside: avoid;
    }
  }
</style>

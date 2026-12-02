<script lang="ts">
  import { addItems, getPlan, ui, visiblePlacements } from '../lib/store.svelte';
  import { arm, listDrop, registerList, registerTrash } from '../lib/drag.svelte';
  import { colorHex, fmtDur, fmtHours, pLen, parseQuick } from '../lib/utils';
  import Icon from './Icon.svelte';

  const plan = $derived(getPlan());
  let text = $state('');
  let input: HTMLInputElement | undefined = $state();
  let sideEl: HTMLElement | undefined = $state();
  let listEl: HTMLElement | undefined = $state();
  let filter = $state('');

  $effect(() => {
    if (ui.quickFocus) input?.focus();
  });
  $effect(() => {
    registerTrash(sideEl ?? null);
  });
  registerList((x, y) => {
    if (!listEl || filter) return null;
    const r = listEl.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top - 10 || y > r.bottom + 10) return null;
    const rows = [...listEl.querySelectorAll<HTMLElement>('[data-row]')];
    for (let i = 0; i < rows.length; i++) {
      const rr = rows[i].getBoundingClientRect();
      if (y < rr.top + rr.height / 2) return i;
    }
    return rows.length;
  });

  const parsed = $derived(parseQuick(text));
  const counts = $derived.by(() => {
    const m = new Map<string, number>();
    for (const p of visiblePlacements()) m.set(p.itemId, (m.get(p.itemId) ?? 0) + 1);
    return m;
  });
  const shown = $derived(
    filter ? plan.items.filter((i) => i.name.toLowerCase().includes(filter.toLowerCase())) : plan.items,
  );
  const placedHours = $derived(
    visiblePlacements().reduce((a, p) => a + pLen(p, plan.items.find((i) => i.id === p.itemId)), 0),
  );

  function submit() {
    const lines = text.split(/\n|;/).map(parseQuick).filter((x) => x !== null);
    if (!lines.length) return;
    addItems(lines);
    text = '';
  }

  function paste(e: ClipboardEvent) {
    const t = e.clipboardData?.getData('text') ?? '';
    if (!t.includes('\n')) return;
    e.preventDefault();
    const lines = t.split(/\r?\n/).map((l) => parseQuick(l.replace(/^[-*•\d.)\s]+/, ''))).filter((x) => x !== null);
    if (lines.length) addItems(lines);
  }

  function rowDown(e: PointerEvent, id: string, len: number) {
    const target = e.currentTarget as HTMLElement;
    arm(e, { kind: 'new', itemId: id, grabOffset: 0, len }, () => {
      const r = target.getBoundingClientRect();
      ui.editor = ui.editor?.itemId === id ? null : { itemId: id, x: r.right + 8, y: r.top - 6 };
    });
  }

  const trashActive = $derived(ui.drag?.kind === 'move' && !ui.drag.copy);
</script>

<aside class="side" bind:this={sideEl} class:trash={trashActive} class:over={ui.drag?.overTrash}>
  <div class="quick">
    <div class="qwrap">
      <Icon name="plus" size={14} />
      <input
        bind:this={input}
        bind:value={text}
        onpaste={paste}
        onkeydown={(e) => {
          if (e.key === 'Enter') submit();
          if (e.key === 'Escape') (text = ''), input?.blur();
        }}
        placeholder="Add item…  e.g. Gym 1.5h x3 #green"
      />
    </div>
    <div class="preview" class:show={!!parsed}>
      {#if parsed}
        <span class="dot" style:background={parsed.color ? colorHex(parsed.color) : 'var(--faint)'}></span>
        <b>{parsed.name}</b>
        <span class="chip">{fmtDur(parsed.duration ?? 2)}</span>
        {#if parsed.target}<span class="chip">×{parsed.target}/wk</span>{/if}
        {#if parsed.scope === 'single'}<span class="chip">one week</span>{/if}
        <span class="enter">↵</span>
      {/if}
    </div>
  </div>

  <div class="listhead">
    <span>Items <span class="n">{plan.items.length}</span></span>
    {#if plan.items.length > 8}
      <input class="filter" bind:value={filter} placeholder="Filter" />
    {/if}
  </div>

  <div class="list" bind:this={listEl}>
    {#each shown as it, i (it.id)}
      {@const n = counts.get(it.id) ?? 0}
      {@const done = it.target ? n >= it.target : n > 0}
      {#if listDrop.index === i}<div class="ins"></div>{/if}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        data-row
        class="row"
        class:editing={ui.editor?.itemId === it.id}
        class:dragging={ui.drag?.kind === 'new' && ui.drag.itemId === it.id}
        class:done
        style:--c={colorHex(it.color)}
        onpointerdown={(e) => rowDown(e, it.id, it.duration)}
      >
        <span class="sw"></span>
        <span class="nm">{it.name}</span>
        {#if plan.settings.abEnabled && it.scope === 'single'}<span class="sc" title="Placed in one week only">1wk</span>{/if}
        <span class="du">{fmtDur(it.duration)}</span>
        <span class="ct" class:full={done} title="Placed this week{it.target ? ' / target' : ''}">
          {#if it.target}{n}/{it.target}{:else}{n ? '×' + n : '–'}{/if}
        </span>
      </div>
    {/each}
    {#if listDrop.index === shown.length}<div class="ins"></div>{/if}
    {#if !plan.items.length}
      <div class="empty">
        <p>Type above to add things you need to fit into your week.</p>
        <p>Paste a list to add many at once.</p>
        <p class="faint">Then drag them onto the grid — or hit <b>Auto-pack</b>.</p>
      </div>
    {/if}
  </div>

  <div class="foot">
    <span>{fmtHours(placedHours)} placed</span>
    <span class="faint">click item to edit · drag to place</span>
  </div>

  {#if trashActive}
    <div class="trashzone"><Icon name="trash" size={18} /> Drop here to remove</div>
  {/if}
</aside>

<style>
  .side {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--panel);
    border-right: 1px solid var(--border);
  }
  .quick {
    padding: 8px 8px 4px;
  }
  .qwrap {
    position: relative;
    display: flex;
    align-items: center;
    color: var(--faint);
  }
  .qwrap :global(svg) {
    position: absolute;
    left: 8px;
    pointer-events: none;
  }
  .qwrap input {
    width: 100%;
    padding-left: 27px;
    height: 32px;
    background: var(--panel-2);
    border-color: transparent;
  }
  .qwrap input:focus {
    background: var(--panel);
  }
  .preview {
    display: flex;
    align-items: center;
    gap: 5px;
    height: 0;
    overflow: hidden;
    font-size: 11.5px;
    color: var(--muted);
    transition: height 0.15s ease;
    padding: 0 4px;
  }
  .preview.show {
    height: 24px;
  }
  .preview b {
    color: var(--text);
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 90px;
  }
  .chip {
    background: var(--panel-2);
    padding: 0 5px;
    border-radius: 4px;
    font-size: 10.5px;
    white-space: nowrap;
  }
  .enter {
    margin-left: auto;
    color: var(--faint);
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 3px;
    flex: none;
  }
  .listhead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 12px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--faint);
    min-height: 26px;
  }
  .listhead .n {
    color: var(--muted);
    margin-left: 3px;
  }
  .filter {
    width: 96px;
    height: 22px;
    padding: 0 6px;
    font-size: 11.5px;
    text-transform: none;
    letter-spacing: 0;
  }
  .list {
    flex: 1;
    overflow-y: auto;
    padding: 0 6px 8px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 7px;
    height: 28px;
    padding: 0 6px;
    border-radius: 6px;
    cursor: grab;
    user-select: none;
    transition: background 0.1s, opacity 0.15s, transform 0.1s;
    touch-action: none;
  }
  .row:hover {
    background: var(--hover);
  }
  .row:active {
    transform: scale(0.99);
  }
  .row.editing {
    background: color-mix(in oklab, var(--c) 14%, transparent);
  }
  .row.dragging {
    opacity: 0.45;
  }
  .sw {
    width: 10px;
    height: 18px;
    border-radius: 3px;
    background: var(--c);
    flex: none;
  }
  .nm {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 500;
  }
  .du {
    color: var(--muted);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
  .sc {
    font-size: 9.5px;
    font-weight: 700;
    color: var(--muted);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 0 3px;
  }
  .ct {
    min-width: 30px;
    text-align: right;
    font-size: 11px;
    color: var(--faint);
    font-variant-numeric: tabular-nums;
  }
  .ct.full {
    color: #10b981;
    font-weight: 600;
  }
  .row.done .nm {
    color: var(--muted);
  }
  .ins {
    height: 2px;
    margin: -1px 6px;
    background: var(--accent);
    border-radius: 2px;
    position: relative;
    z-index: 1;
  }
  .empty {
    padding: 10px 8px;
    color: var(--muted);
    font-size: 12px;
  }
  .empty p {
    margin: 0 0 6px;
  }
  .faint {
    color: var(--faint);
  }
  .foot {
    display: flex;
    justify-content: space-between;
    padding: 6px 12px;
    border-top: 1px solid var(--border);
    font-size: 11px;
    color: var(--muted);
    gap: 8px;
    white-space: nowrap;
  }
  .foot .faint {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .trashzone {
    position: absolute;
    inset: 6px;
    border: 2px dashed var(--border-strong);
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: var(--muted);
    font-weight: 600;
    background: color-mix(in oklab, var(--panel) 85%, transparent);
    backdrop-filter: blur(2px);
    pointer-events: none;
    animation: fade 0.15s;
    transition: all 0.12s;
  }
  .side.over .trashzone {
    border-color: var(--danger);
    color: var(--danger);
    background: color-mix(in oklab, var(--danger) 10%, var(--panel));
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
</style>

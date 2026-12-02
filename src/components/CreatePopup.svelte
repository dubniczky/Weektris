<script lang="ts">
  import { addItems, getPlan, placeItem, ui } from '../lib/store.svelte';
  import { colorHex, fmtDur, parseQuick } from '../lib/utils';

  let { sel, rect }: { sel: { day: number; start: number; len: number }; rect: { x: number; w: number; top: number; bottom: number } } = $props();

  let text = $state('');
  let active = $state(0);
  let el: HTMLInputElement | undefined = $state();
  $effect(() => el?.focus());

  const matches = $derived.by(() => {
    const q = text.trim().toLowerCase();
    const items = getPlan().items;
    const list = q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
    return list.slice(0, 6);
  });
  const parsed = $derived(parseQuick(text));
  // "new" row is shown unless the text exactly matches an existing item
  const showNew = $derived(!!parsed && !getPlan().items.some((i) => i.name.toLowerCase() === parsed!.name.toLowerCase()));
  const total = $derived(matches.length + (showNew ? 1 : 0));
  $effect(() => {
    void text;
    active = 0;
  });

  const W = 240;
  const pos = $derived.by(() => {
    let x = rect.x + rect.w / 2 - W / 2;
    x = Math.max(8, Math.min(window.innerWidth - W - 8, x));
    const below = rect.bottom + 6;
    const h = 44 + total * 28;
    const y = below + h > window.innerHeight - 8 ? Math.max(8, rect.top - h - 6) : below;
    return { x, y };
  });

  function choose(i: number) {
    if (showNew && i === 0) {
      const [it] = addItems([{ ...parsed!, duration: parsed!.duration ?? sel.len }]);
      placeItem(it.id, sel.day, sel.start, parsed!.duration ?? sel.len);
    } else {
      const it = matches[i - (showNew ? 1 : 0)];
      if (it) placeItem(it.id, sel.day, sel.start, sel.len);
    }
    ui.create = null;
  }

  function key(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Escape') ui.create = null;
    else if (e.key === 'ArrowDown') (active = (active + 1) % Math.max(1, total)), e.preventDefault();
    else if (e.key === 'ArrowUp') (active = (active - 1 + total) % Math.max(1, total)), e.preventDefault();
    else if (e.key === 'Enter' && total) choose(active);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onpointerdown={() => (ui.create = null)}></div>
<div class="pop" style:left="{pos.x}px" style:top="{pos.y}px" style:width="{W}px">
  <input bind:this={el} bind:value={text} onkeydown={key} placeholder="Name it, or pick an item…  ({fmtDur(sel.len)})" />
  {#if total}
    <div class="list">
      {#if showNew}
        <button class="row" class:on={active === 0} onclick={() => choose(0)} onpointerenter={() => (active = 0)}>
          <span class="dot" style:background={colorHex(parsed!.color ?? 'slate')}></span>
          <span class="nm">Create “{parsed!.name}”</span>
          <span class="meta">{fmtDur(parsed!.duration ?? sel.len)}</span>
        </button>
      {/if}
      {#each matches as m, i (m.id)}
        {@const idx = i + (showNew ? 1 : 0)}
        <button class="row" class:on={active === idx} onclick={() => choose(idx)} onpointerenter={() => (active = idx)}>
          <span class="dot" style:background={colorHex(m.color)}></span>
          <span class="nm">{m.name}</span>
          <span class="meta">{fmtDur(sel.len)}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 49;
  }
  .pop {
    position: fixed;
    z-index: 50;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 9px;
    box-shadow: var(--shadow);
    padding: 5px;
    animation: pop 0.12s cubic-bezier(0.2, 0.9, 0.3, 1.2);
  }
  input {
    width: 100%;
  }
  .list {
    margin-top: 4px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    height: 28px;
    padding: 0 7px;
    border-radius: 5px;
    text-align: left;
  }
  .row.on {
    background: var(--hover);
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 3px;
    flex: none;
  }
  .nm {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    color: var(--faint);
    font-size: 11px;
  }
</style>

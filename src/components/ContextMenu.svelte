<script lang="ts">
  import { commit, duplicatePlacement, getPlan, itemById, placementById, removePlacement, setPlacementWeek, ui, updatePlacement } from '../lib/store.svelte';
  import { PALETTE, PALETTE_KEYS, fmtDur } from '../lib/utils';
  import Icon from './Icon.svelte';

  let { placementId, x, y }: { placementId: string; x: number; y: number } = $props();
  const p = $derived(placementById(placementId));
  const item = $derived(p ? itemById(p.itemId) : undefined);
  const ab = $derived(getPlan().settings.abEnabled);
  const close = () => (ui.ctx = null);
  const left = $derived(Math.min(x, window.innerWidth - 210));
  const top = $derived(Math.min(y, window.innerHeight - (ab ? 330 : 250)));
  const run = (fn: () => void) => () => (fn(), close());
</script>

{#if p && item}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="bd" onpointerdown={close} oncontextmenu={(e) => (e.preventDefault(), close())}></div>
  <div class="menu" style:left="{left}px" style:top="{top}px">
    <div class="label">{item.name} · {fmtDur(p.len ?? item.duration)}</div>
    <button class="mi" onclick={run(() => (ui.editor = { itemId: item.id, x: x + 8, y }))}><Icon name="edit" size={14} /> Edit item <span class="kbd">↵</span></button>
    <button class="mi" onclick={run(() => duplicatePlacement(p.id))}><Icon name="copy" size={14} /> Duplicate <span class="kbd">D</span></button>
    {#if p.len !== undefined}
      <button class="mi" onclick={run(() => updatePlacement(p.id, { len: undefined }))}><Icon name="undo" size={14} /> Reset to {fmtDur(item.duration)}</button>
    {/if}
    <div class="colors">
      {#each PALETTE_KEYS.slice(0, 19) as k}
        <button class="c" class:on={item.color === k} style:background={PALETTE[k]} aria-label={k} onclick={() => commit(() => (item.color = k))}></button>
      {/each}
    </div>
    {#if ab}
      <div class="sep"></div>
      <div class="label">Appears in</div>
      <button class="mi" class:on={p.week === 'AB'} onclick={run(() => setPlacementWeek(p.id, 'AB'))}><Icon name="layers" size={14} /> Both weeks</button>
      <button class="mi" class:on={p.week === 'A'} onclick={run(() => setPlacementWeek(p.id, 'A'))}><span class="wk">A</span> Week A only</button>
      <button class="mi" class:on={p.week === 'B'} onclick={run(() => setPlacementWeek(p.id, 'B'))}><span class="wk">B</span> Week B only</button>
    {/if}
    <div class="sep"></div>
    <button class="mi danger" onclick={run(() => removePlacement(p.id))}><Icon name="trash" size={14} /> Remove <span class="kbd">Del</span></button>
  </div>
{/if}

<style>
  .bd {
    position: fixed;
    inset: 0;
    z-index: 59;
  }
  .danger {
    color: var(--danger);
  }
  .wk {
    width: 14px;
    text-align: center;
    font-weight: 800;
    font-size: 11px;
  }
  .colors {
    display: grid;
    grid-template-columns: repeat(10, 1fr);
    gap: 3px;
    padding: 5px 8px;
  }
  .c {
    aspect-ratio: 1;
    border-radius: 3px;
  }
  .c:hover {
    transform: scale(1.2);
  }
  .c.on {
    box-shadow:
      0 0 0 1.5px var(--panel),
      0 0 0 3px var(--text);
  }
</style>

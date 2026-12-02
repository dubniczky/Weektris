<script lang="ts">
  import { beginTransaction, deleteItem, duplicateItem, endTransaction, getPlan, itemById, ui, visiblePlacements } from '../lib/store.svelte';
  import { PALETTE, PALETTE_KEYS, fmtDur, fmtHours, pLen } from '../lib/utils';
  import Icon from './Icon.svelte';

  let { itemId, x, y }: { itemId: string; x: number; y: number } = $props();
  const item = $derived(itemById(itemId));
  const plan = $derived(getPlan());
  let nameEl: HTMLInputElement | undefined = $state();
  let box: HTMLDivElement | undefined = $state();

  $effect(() => {
    void itemId;
    beginTransaction();
    nameEl?.focus();
    nameEl?.select();
    return () => endTransaction();
  });

  const W = 264;
  let h = $state(320);
  $effect(() => {
    if (box) h = box.offsetHeight;
  });
  const left = $derived(Math.max(8, Math.min(window.innerWidth - W - 8, x)));
  const top = $derived(Math.max(8, Math.min(window.innerHeight - h - 8, y)));

  const placed = $derived(visiblePlacements().filter((p) => p.itemId === itemId));
  const close = () => (ui.editor = null);

  function key(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT')) close();
  }
</script>

{#if item}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="backdrop" onpointerdown={close}></div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="ed" bind:this={box} style:left="{left}px" style:top="{top}px" style:width="{W}px" onkeydown={key}>
    <input class="name" bind:this={nameEl} bind:value={item.name} placeholder="Item name" style:--c={PALETTE[item.color] ?? item.color} />

    <div class="swatches">
      {#each PALETTE_KEYS as k}
        <button
          class="sw"
          class:on={item.color === k}
          style:background={PALETTE[k]}
          title={k}
          aria-label={k}
          onclick={() => (item.color = k)}
        ></button>
      {/each}
      <label class="sw custom" class:on={!PALETTE[item.color]} title="Custom colour">
        <input type="color" value={PALETTE[item.color] ?? item.color} oninput={(e) => (item.color = (e.target as HTMLInputElement).value)} />
      </label>
    </div>

    <div class="field">
      <span class="lbl">Default length</span>
      <div class="stepper">
        <button class="btn icon" onclick={() => (item.duration = Math.max(1, item.duration - 1))}>−</button>
        <span class="val">{fmtDur(item.duration)}</span>
        <button class="btn icon" onclick={() => (item.duration = Math.min(48, item.duration + 1))}>+</button>
      </div>
    </div>

    <div class="field">
      <span class="lbl">Per week</span>
      <div class="stepper">
        <button class="btn icon" onclick={() => (item.target = item.target && item.target > 1 ? item.target - 1 : undefined)}>−</button>
        <span class="val">{item.target ? '×' + item.target : 'any'}</span>
        <button class="btn icon" onclick={() => (item.target = (item.target ?? 0) + 1)}>+</button>
      </div>
    </div>

    {#if plan.settings.abEnabled}
      <div class="field">
        <span class="lbl">New blocks go in</span>
        <div class="seg">
          <button class:on={item.scope === 'both'} onclick={() => (item.scope = 'both')}>A + B</button>
          <button class:on={item.scope === 'single'} onclick={() => (item.scope = 'single')}>Current only</button>
        </div>
      </div>
    {/if}

    <textarea rows="2" placeholder="Notes…" bind:value={item.notes}></textarea>

    <div class="stats">
      Placed {placed.length}× this week · {fmtHours(placed.reduce((a, p) => a + pLen(p, item), 0))}
    </div>

    <div class="actions">
      <button class="btn" onclick={() => (duplicateItem(item.id), close())}><Icon name="copy" size={13} /> Duplicate</button>
      <button class="btn danger" onclick={() => deleteItem(item.id)}><Icon name="trash" size={13} /> Delete</button>
      <button class="btn primary" style="margin-left:auto" onclick={close}>Done</button>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 49;
  }
  .ed {
    position: fixed;
    z-index: 50;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 11px;
    box-shadow: var(--shadow);
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 9px;
    animation: pop 0.14s cubic-bezier(0.2, 0.9, 0.3, 1.2);
  }
  .name {
    font-weight: 600;
    font-size: 14px;
    border-left: 4px solid var(--c);
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(10, 1fr);
    gap: 5px;
  }
  .sw {
    aspect-ratio: 1;
    border-radius: 5px;
    transition: transform 0.1s, box-shadow 0.1s;
    position: relative;
  }
  .sw:hover {
    transform: scale(1.15);
  }
  .sw.on {
    box-shadow:
      0 0 0 2px var(--panel),
      0 0 0 4px var(--text);
  }
  .custom {
    background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red);
    cursor: pointer;
    overflow: hidden;
  }
  .custom input {
    opacity: 0;
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    cursor: pointer;
  }
  .field {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .lbl {
    color: var(--muted);
    font-size: 12px;
  }
  .stepper {
    display: flex;
    align-items: center;
    background: var(--panel-2);
    border-radius: 7px;
  }
  .stepper .btn {
    height: 26px;
    width: 26px;
    font-size: 15px;
  }
  .val {
    min-width: 46px;
    text-align: center;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  textarea {
    resize: vertical;
    font-size: 12px;
  }
  .stats {
    font-size: 11px;
    color: var(--faint);
  }
  .actions {
    display: flex;
    gap: 4px;
  }
</style>

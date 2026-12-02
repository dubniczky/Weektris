<script lang="ts">
  import { app, getPlan, itemById, viewWeek, visiblePlacements } from '../lib/store.svelte';
  import { DAY_SHORT, colorHex, fmtHours, pLen } from '../lib/utils';

  const plan = $derived(getPlan());
  const s = $derived(plan.settings);
  const ps = $derived(visiblePlacements());
  const capacity = $derived((s.endHour - s.startHour) * 2 * s.days);

  const perItem = $derived.by(() => {
    const m = new Map<string, { slots: number; n: number }>();
    for (const p of ps) {
      const it = itemById(p.itemId);
      if (!it) continue;
      const e = m.get(it.id) ?? { slots: 0, n: 0 };
      e.slots += pLen(p, it);
      e.n++;
      m.set(it.id, e);
    }
    return plan.items
      .map((it) => ({ it, ...(m.get(it.id) ?? { slots: 0, n: 0 }) }))
      .sort((a, b) => b.slots - a.slots);
  });
  const total = $derived(perItem.reduce((a, x) => a + x.slots, 0));
  const maxItem = $derived(Math.max(1, ...perItem.map((x) => x.slots)));

  const perDay = $derived(
    Array.from({ length: s.days }, (_, d) => ps.filter((p) => p.day === d).reduce((a, p) => a + pLen(p, itemById(p.itemId)), 0)),
  );
  const maxDay = $derived(Math.max(1, ...perDay));

  const perColor = $derived.by(() => {
    const m = new Map<string, number>();
    for (const x of perItem) if (x.slots) m.set(x.it.color, (m.get(x.it.color) ?? 0) + x.slots);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  });

  const missing = $derived(perItem.filter((x) => x.it.target && x.n < x.it.target));
</script>

<aside class="sum">
  <div class="kpis">
    <div class="kpi">
      <div class="v">{fmtHours(total)}</div>
      <div class="k">planned{s.abEnabled ? ' · wk ' + viewWeek() : ''}</div>
    </div>
    <div class="kpi">
      <div class="v">{fmtHours(Math.max(0, capacity - total))}</div>
      <div class="k">free of {fmtHours(capacity)}</div>
    </div>
  </div>

  {#if perColor.length}
    <div class="bar" title="Share by colour">
      {#each perColor as [c, v]}
        <span style:flex={v} style:background={colorHex(c)}></span>
      {/each}
    </div>
  {/if}

  <h4>By day</h4>
  <div class="days">
    {#each perDay as v, d}
      <div class="day">
        <div class="col"><span style:height="{(v / maxDay) * 100}%"></span></div>
        <div class="dl">{DAY_SHORT[d][0]}{DAY_SHORT[d][1]}</div>
        <div class="dv">{v ? fmtHours(v) : ''}</div>
      </div>
    {/each}
  </div>

  {#if missing.length}
    <h4>Still to place</h4>
    {#each missing as x (x.it.id)}
      <div class="miss">
        <span class="dot" style:background={colorHex(x.it.color)}></span>
        <span class="nm">{x.it.name}</span>
        <span class="v">{x.it.target! - x.n} left</span>
      </div>
    {/each}
  {/if}

  <h4>By item</h4>
  <div class="items">
    {#each perItem.filter((x) => x.slots) as x (x.it.id)}
      <div class="it" style:--c={colorHex(x.it.color)}>
        <div class="fill" style:width="{(x.slots / maxItem) * 100}%"></div>
        <span class="nm">{x.it.name}</span>
        <span class="v">{fmtHours(x.slots)}</span>
      </div>
    {:else}
      <div class="none">Nothing placed yet.</div>
    {/each}
  </div>
  {#if app.plans.length > 1}
    <div class="foot">{app.plans.length} plans saved locally</div>
  {/if}
</aside>

<style>
  .sum {
    background: var(--panel);
    border-left: 1px solid var(--border);
    padding: 10px 12px;
    overflow-y: auto;
    min-height: 0;
    font-size: 12px;
  }
  .kpis {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .kpi .v {
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }
  .kpi .k {
    color: var(--faint);
    font-size: 11px;
  }
  .bar {
    display: flex;
    height: 6px;
    border-radius: 3px;
    overflow: hidden;
    margin-top: 10px;
    gap: 1px;
  }
  .bar span {
    transition: flex 0.3s;
  }
  h4 {
    margin: 14px 0 6px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--faint);
    font-weight: 600;
  }
  .days {
    display: flex;
    gap: 4px;
    height: 70px;
  }
  .day {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .col {
    flex: 1;
    width: 100%;
    background: var(--panel-2);
    border-radius: 4px;
    display: flex;
    align-items: flex-end;
    overflow: hidden;
  }
  .col span {
    width: 100%;
    background: var(--accent);
    opacity: 0.75;
    border-radius: 4px 4px 0 0;
    transition: height 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .dl {
    font-size: 10px;
    color: var(--muted);
    margin-top: 2px;
  }
  .dv {
    font-size: 9.5px;
    color: var(--faint);
    height: 12px;
  }
  .items {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .it {
    position: relative;
    display: flex;
    justify-content: space-between;
    padding: 3px 6px;
    border-radius: 4px;
    overflow: hidden;
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: color-mix(in oklab, var(--c) 22%, transparent);
    border-left: 3px solid var(--c);
    border-radius: 4px;
    transition: width 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .nm {
    position: relative;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .v {
    position: relative;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
    margin-left: 6px;
    white-space: nowrap;
  }
  .miss {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 0;
  }
  .miss .nm {
    flex: 1;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 3px;
    flex: none;
  }
  .none {
    color: var(--faint);
  }
  .foot {
    margin-top: 16px;
    color: var(--faint);
    font-size: 11px;
  }
</style>

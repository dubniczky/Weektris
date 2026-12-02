<script lang="ts">
  import { app, clearWeek, commit, getPlan, resetAll, setHours, ui } from '../lib/store.svelte';
  import { currentABWeek, fmtSlot, isoWeek } from '../lib/utils';
  import Icon from './Icon.svelte';

  const plan = $derived(getPlan());
  const s = $derived(plan.settings);
  const close = () => (ui.modal = null);
  const hours = Array.from({ length: 25 }, (_, i) => i);

  function toggleAB() {
    commit(() => (s.abEnabled = !s.abEnabled));
    if (s.abEnabled) app.viewWeek = currentABWeek(app.aWeekParity);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bd" onpointerdown={close}>
  <div class="modal" onpointerdown={(e) => e.stopPropagation()}>
    <div class="mh">
      <h3>{ui.modal === 'settings' ? 'Settings' : 'Shortcuts & tips'}</h3>
      <button class="btn icon" onclick={close}><Icon name="x" /></button>
    </div>

    {#if ui.modal === 'settings'}
      <div class="sec">Plan · {plan.name}</div>
      <div class="row">
        <span>Visible hours</span>
        <div class="hrs">
          <select value={s.startHour} onchange={(e) => setHours(+(e.target as HTMLSelectElement).value, s.endHour)}>
            {#each hours.slice(0, 24) as h}<option value={h}>{fmtSlot(h * 2, app.clock24)}</option>{/each}
          </select>
          –
          <select value={s.endHour} onchange={(e) => setHours(s.startHour, +(e.target as HTMLSelectElement).value)}>
            {#each hours.slice(1) as h}<option value={h} disabled={h <= s.startHour}>{fmtSlot(h * 2, app.clock24)}</option>{/each}
          </select>
        </div>
      </div>
      <div class="row">
        <span>
          A / B weeks
          <small>Alternate between two week layouts. Blocks can live in both weeks or just one.</small>
        </span>
        <button class="toggle" class:on={s.abEnabled} onclick={toggleAB} aria-label="Toggle A/B weeks"><i></i></button>
      </div>
      {#if s.abEnabled}
        <div class="row">
          <span>
            Week A is
            <small>This week is ISO week {isoWeek()} → currently week {currentABWeek(app.aWeekParity)}</small>
          </span>
          <div class="seg">
            <button class:on={app.aWeekParity === 'odd'} onclick={() => (app.aWeekParity = 'odd')}>Odd weeks</button>
            <button class:on={app.aWeekParity === 'even'} onclick={() => (app.aWeekParity = 'even')}>Even weeks</button>
          </div>
        </div>
      {/if}

      <div class="sec">App</div>
      <div class="row">
        <span>Time format</span>
        <div class="seg">
          <button class:on={app.clock24} onclick={() => (app.clock24 = true)}>24h</button>
          <button class:on={!app.clock24} onclick={() => (app.clock24 = false)}>12h</button>
        </div>
      </div>
      <div class="row">
        <span>Theme</span>
        <div class="seg">
          {#each ['system', 'light', 'dark'] as const as t}
            <button class:on={app.theme === t} onclick={() => (app.theme = t)}>{t[0].toUpperCase() + t.slice(1)}</button>
          {/each}
        </div>
      </div>
      <div class="row danger">
        <span>Danger zone <small>Undo works for both.</small></span>
        <div style="display:flex;gap:6px">
          <button class="btn" onclick={() => (clearWeek(), close())}>Clear week</button>
          <button class="btn danger" onclick={() => confirm('Delete ALL plans and items?') && (resetAll(), close())}>Reset everything</button>
        </div>
      </div>
      <p class="note">Everything is stored in this browser’s local storage. Use <b>Export</b> to back up or move to another browser.</p>
    {:else}
      <div class="cols">
        <div>
          <div class="sec">Grid</div>
          <dl>
            <dt>Drag item → grid</dt><dd>place it</dd>
            <dt>Drag on empty grid</dt><dd>draw a block, then name it</dd>
            <dt>Double-click empty</dt><dd>new 1h block</dd>
            <dt>Drag block edges</dt><dd>resize</dd>
            <dt><span class="kbd">Alt</span> + drag</dt><dd>copy block</dd>
            <dt>Drag block → sidebar</dt><dd>remove</dd>
            <dt>Double-click block</dt><dd>edit item</dd>
            <dt>Right-click block</dt><dd>colour, A/B, more</dd>
          </dl>
          <div class="sec">Quick add</div>
          <code>Gym 1.5h x3 #green</code>
          <dl>
            <dt><code>2h 90m 1h30</code></dt><dd>length</dd>
            <dt><code>x3</code></dt><dd>times per week</dd>
            <dt><code>#blue #f80</code></dt><dd>colour</dd>
            <dt><code>@1 / @2</code></dt><dd>one week / both (A/B)</dd>
          </dl>
          <p class="note">Paste a multi-line list to add many items at once.</p>
        </div>
        <div>
          <div class="sec">Keyboard</div>
          <dl>
            <dt><span class="kbd">N</span> or <span class="kbd">/</span></dt><dd>quick add</dd>
            <dt><span class="kbd">⌘Z</span> <span class="kbd">⇧⌘Z</span></dt><dd>undo / redo</dd>
            <dt><span class="kbd">←↑↓→</span></dt><dd>move selected</dd>
            <dt><span class="kbd">⇧↑</span> <span class="kbd">⇧↓</span></dt><dd>shorten / lengthen</dd>
            <dt><span class="kbd">Del</span></dt><dd>remove selected</dd>
            <dt><span class="kbd">D</span></dt><dd>duplicate selected</dd>
            <dt><span class="kbd">Enter</span></dt><dd>edit selected item</dd>
            <dt><span class="kbd">P</span></dt><dd>auto-pack</dd>
            <dt><span class="kbd">W</span></dt><dd>switch A / B week</dd>
            <dt><span class="kbd">5</span> <span class="kbd">7</span></dt><dd>workweek / full week</dd>
            <dt><span class="kbd">S</span></dt><dd>toggle summary</dd>
            <dt><span class="kbd">T</span></dt><dd>cycle theme</dd>
            <dt><span class="kbd">Esc</span></dt><dd>cancel / deselect</dd>
          </dl>
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .bd {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: rgba(10, 12, 18, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    animation: fade 0.15s;
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  .modal {
    width: 560px;
    max-height: 88vh;
    overflow: auto;
    background: var(--panel);
    border-radius: 14px;
    border: 1px solid var(--border);
    box-shadow: var(--shadow-lift);
    padding: 16px 20px 18px;
    animation: pop 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.2);
  }
  .mh {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h3 {
    margin: 0;
    font-size: 16px;
  }
  .sec {
    margin: 16px 0 6px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--faint);
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .row > span {
    display: flex;
    flex-direction: column;
  }
  small {
    color: var(--faint);
    font-size: 11.5px;
    margin-top: 2px;
  }
  .hrs {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .toggle {
    width: 36px;
    height: 20px;
    border-radius: 10px;
    background: var(--border-strong);
    position: relative;
    transition: background 0.15s;
    flex: none;
  }
  .toggle i {
    position: absolute;
    left: 2px;
    top: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: white;
    transition: transform 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.3);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  }
  .toggle.on {
    background: var(--accent);
  }
  .toggle.on i {
    transform: translateX(16px);
  }
  .note {
    color: var(--muted);
    font-size: 12px;
    margin: 14px 0 0;
  }
  .cols {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 5px 12px;
    margin: 6px 0;
    font-size: 12px;
  }
  dt {
    font-weight: 500;
  }
  dd {
    margin: 0;
    color: var(--muted);
  }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px;
    background: var(--panel-2);
    padding: 1px 5px;
    border-radius: 4px;
  }
</style>

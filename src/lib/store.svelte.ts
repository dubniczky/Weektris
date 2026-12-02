import type { Item, ItemScope, Placement, PlacementWeek, Plan, Store, WeekId } from './types';
import { PALETTE_KEYS, clamp, currentABWeek, pLen, uid, visibleIn, type ParsedItem } from './utils';

const KEY = 'weektris:v1';

function newPlan(name = 'My week'): Plan {
  return {
    id: uid(),
    name,
    items: [],
    placements: [],
    settings: { days: 5, startHour: 7, endHour: 22, abEnabled: false },
  };
}

function demoPlan(): Plan {
  const p = newPlan('My week');
  const mk = (name: string, color: string, duration: number, target?: number, scope: ItemScope = 'both'): Item => ({
    id: uid(), name, color, duration, target, scope,
  });
  const deep = mk('Deep work', 'indigo', 4, 4);
  const gym = mk('Gym', 'green', 3, 3);
  const stand = mk('Standup', 'amber', 1, 5);
  const read = mk('Reading', 'violet', 2, 2);
  const groceries = mk('Groceries', 'orange', 2, 1);
  p.items.push(deep, gym, stand, read, groceries);
  for (let d = 0; d < 5; d++) p.placements.push({ id: uid(), itemId: stand.id, day: d, start: 19, week: 'AB' });
  p.placements.push({ id: uid(), itemId: deep.id, day: 0, start: 20, week: 'AB' });
  p.placements.push({ id: uid(), itemId: gym.id, day: 1, start: 36, week: 'AB' });
  return p;
}

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Store;
      if (s?.plans?.length) {
        if (!s.plans.some((p) => p.id === s.activePlanId)) s.activePlanId = s.plans[0].id;
        return Object.assign({ theme: 'system', viewWeek: 'A', showSummary: true, clock24: true, aWeekParity: 'odd' }, s);
      }
    }
  } catch (e) {
    console.warn('Weektris: could not load saved data', e);
  }
  const p = demoPlan();
  return {
    version: 1, plans: [p], activePlanId: p.id, theme: 'system', viewWeek: 'A',
    showSummary: true, clock24: true, aWeekParity: 'odd',
  };
}

export const app: Store = $state(load());

// Persist on every change (JSON.stringify reads deeply, so the effect tracks everything)
$effect.root(() => {
  $effect(() => {
    const json = JSON.stringify(app);
    try {
      localStorage.setItem(KEY, json);
    } catch {}
  });
});

export const getPlan = (): Plan => app.plans.find((p) => p.id === app.activePlanId) ?? app.plans[0];

/** The week currently being edited (forced to A when A/B is off). */
export const viewWeek = (): WeekId => (getPlan().settings.abEnabled ? app.viewWeek : 'A');

// ───────────────────────── UI (non-persisted) ─────────────────────────
export type DragKind = 'new' | 'move' | 'resize-top' | 'resize-bottom' | 'create';
export interface DragState {
  kind: DragKind;
  itemId?: string;
  placementId?: string;
  grabOffset: number; // slots between block start and pointer
  len: number;
  x: number;
  y: number;
  target: { day: number; start: number; len: number } | null;
  copy: boolean;
  overTrash: boolean;
  anchor?: { day: number; slot: number }; // for create
}

export const ui = $state({
  selectedId: null as string | null,
  editor: null as null | { itemId: string; x: number; y: number },
  ctx: null as null | { placementId: string; x: number; y: number },
  create: null as null | { day: number; start: number; len: number },
  drag: null as DragState | null,
  modal: null as null | 'settings' | 'help',
  toast: null as null | { msg: string; id: number },
  quickFocus: 0,
});

let toastTimer: ReturnType<typeof setTimeout>;
export function toast(msg: string) {
  ui.toast = { msg, id: Date.now() };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (ui.toast = null), 2200);
}

// ───────────────────────── History ─────────────────────────
interface Snap {
  plans: string;
  active: string;
}
const past: Snap[] = $state([]);
const future: Snap[] = $state([]);
export const history = {
  get canUndo() { return past.length > 0; },
  get canRedo() { return future.length > 0; },
};
const snap = (): Snap => ({ plans: JSON.stringify(app.plans), active: app.activePlanId });
function restore(s: Snap) {
  app.plans = JSON.parse(s.plans);
  app.activePlanId = s.active;
  ui.selectedId = null;
}

/** Record the current state, then run the mutation. */
export function commit(fn: () => void) {
  past.push(snap());
  if (past.length > 200) past.shift();
  future.length = 0;
  fn();
}

/** For live edits (editor popover): take a snapshot now, push it later only if something changed. */
let pending: Snap | null = null;
export function beginTransaction() { pending = snap(); }
export function endTransaction() {
  if (pending && pending.plans !== JSON.stringify(app.plans)) {
    past.push(pending);
    future.length = 0;
  }
  pending = null;
}

export function undo() {
  const s = past.pop();
  if (!s) return toast('Nothing to undo');
  future.push(snap());
  restore(s);
}
export function redo() {
  const s = future.pop();
  if (!s) return toast('Nothing to redo');
  past.push(snap());
  restore(s);
}

// ───────────────────────── Items ─────────────────────────
export const itemById = (id: string) => getPlan().items.find((i) => i.id === id);

function nextColor(): string {
  const used = getPlan().items.map((i) => i.color);
  return PALETTE_KEYS.find((k) => !used.includes(k)) ?? PALETTE_KEYS[used.length % PALETTE_KEYS.length];
}

export function addItems(parsed: ParsedItem[]): Item[] {
  const created: Item[] = [];
  commit(() => {
    for (const p of parsed) {
      const it: Item = {
        id: uid(),
        name: p.name,
        color: p.color ?? nextColor(),
        duration: p.duration ?? 2,
        scope: p.scope ?? 'both',
        target: p.target,
      };
      getPlan().items.push(it);
      created.push(it);
    }
  });
  return created;
}

export function deleteItem(id: string) {
  const plan = getPlan();
  commit(() => {
    plan.items = plan.items.filter((i) => i.id !== id);
    plan.placements = plan.placements.filter((p) => p.itemId !== id);
  });
  if (ui.editor?.itemId === id) ui.editor = null;
}

export function duplicateItem(id: string) {
  const it = itemById(id);
  if (!it) return;
  commit(() => {
    const plan = getPlan();
    const idx = plan.items.indexOf(it);
    plan.items.splice(idx + 1, 0, { ...$state.snapshot(it), id: uid(), name: it.name + ' copy' });
  });
}

export function moveItemInList(id: string, toIndex: number) {
  const plan = getPlan();
  const from = plan.items.findIndex((i) => i.id === id);
  if (from < 0 || from === toIndex) return;
  commit(() => {
    const [it] = plan.items.splice(from, 1);
    plan.items.splice(toIndex > from ? toIndex - 1 : toIndex, 0, it);
  });
}

// ───────────────────────── Placements ─────────────────────────
export function visiblePlacements(): Placement[] {
  const plan = getPlan();
  const w = viewWeek();
  return plan.placements.filter((p) => visibleIn(p.week, w) && p.day < plan.settings.days);
}

export function weekForNew(item: Item): PlacementWeek {
  const plan = getPlan();
  if (!plan.settings.abEnabled) return 'AB';
  return item.scope === 'both' ? 'AB' : viewWeek();
}

export function placeItem(itemId: string, day: number, start: number, len?: number): Placement | undefined {
  const it = itemById(itemId);
  if (!it) return;
  const p: Placement = { id: uid(), itemId, day, start, week: weekForNew(it) };
  if (len && len !== it.duration) p.len = len;
  commit(() => getPlan().placements.push(p));
  ui.selectedId = p.id;
  return p;
}

export const placementById = (id: string) => getPlan().placements.find((p) => p.id === id);

export function updatePlacement(id: string, patch: Partial<Placement>, record = true) {
  const p = placementById(id);
  if (!p) return;
  const apply = () => {
    Object.assign(p, patch);
    const it = itemById(p.itemId);
    if (p.len !== undefined && it && p.len === it.duration) delete p.len;
  };
  record ? commit(apply) : apply();
}

export function removePlacement(id: string) {
  const plan = getPlan();
  commit(() => (plan.placements = plan.placements.filter((p) => p.id !== id)));
  if (ui.selectedId === id) ui.selectedId = null;
}

export function duplicatePlacement(id: string) {
  const p = placementById(id);
  if (!p) return;
  const it = itemById(p.itemId);
  const len = pLen(p, it);
  const end = getPlan().settings.endHour * 2;
  const start = p.start + len + len <= end ? p.start + len : Math.max(0, p.start - len);
  const np: Placement = { ...$state.snapshot(p), id: uid(), start };
  commit(() => getPlan().placements.push(np));
  ui.selectedId = np.id;
}

export function setPlacementWeek(id: string, week: PlacementWeek) {
  updatePlacement(id, { week });
}

export function clearWeek() {
  const plan = getPlan();
  const w = viewWeek();
  const ab = plan.settings.abEnabled;
  const other: WeekId = w === 'A' ? 'B' : 'A';
  const hit = (p: Placement) => visibleIn(p.week, w) && p.day < plan.settings.days;
  if (!plan.placements.some(hit)) return toast('Nothing to clear');
  commit(() => {
    // In A/B mode, shared (A+B) blocks stay in the other week only.
    plan.placements = plan.placements
      .filter((p) => !hit(p) || (ab && p.week === 'AB'))
      .map((p) => (hit(p) ? { ...p, week: other } : p));
  });
  toast(`Cleared ${ab ? 'week ' + w : 'the week'}`);
}

export function placedCount(itemId: string): number {
  return visiblePlacements().filter((p) => p.itemId === itemId).length;
}

// ───────────────────────── Auto-pack ─────────────────────────
export function autoPack() {
  const plan = getPlan();
  const { days, startHour, endHour, abEnabled } = plan.settings;
  const lo = startHour * 2;
  const hi = endHour * 2;
  const w = viewWeek();
  // occupancy per week, per day, per slot
  const occ: Record<WeekId, boolean[][]> = {
    A: Array.from({ length: 7 }, () => Array(48).fill(false)),
    B: Array.from({ length: 7 }, () => Array(48).fill(false)),
  };
  const mark = (p: { day: number; start: number; week: PlacementWeek }, len: number) => {
    for (const wk of ['A', 'B'] as WeekId[]) {
      if (!visibleIn(p.week, wk)) continue;
      for (let s = p.start; s < p.start + len && s < 48; s++) occ[wk][p.day][s] = true;
    }
  };
  for (const p of plan.placements) mark(p, pLen(p, itemById(p.itemId)));

  const load = (d: number) => occ[w][d].slice(lo, hi).filter(Boolean).length;
  const free = (week: PlacementWeek, d: number, s: number, len: number) => {
    if (s < lo || s + len > hi) return false;
    for (const wk of ['A', 'B'] as WeekId[]) {
      if (!visibleIn(week, wk) || (!abEnabled && wk === 'B')) continue;
      for (let i = s; i < s + len; i++) if (occ[wk][d][i]) return false;
    }
    return true;
  };

  // biggest pieces first — classic bin-packing heuristic
  const queue: { item: Item; count: number }[] = [];
  for (const it of plan.items) {
    const want = it.target ?? 1;
    const have = plan.placements.filter((p) => p.itemId === it.id && visibleIn(p.week, w) && p.day < days).length;
    if (want > have) queue.push({ item: it, count: want - have });
  }
  queue.sort((a, b) => b.item.duration - a.item.duration);

  const created: Placement[] = [];
  let failed = 0;
  for (const { item, count } of queue) {
    const usedDays = new Set(
      plan.placements.filter((p) => p.itemId === item.id && visibleIn(p.week, w)).map((p) => p.day),
    );
    const week = weekForNew(item);
    for (let n = 0; n < count; n++) {
      // spread: prefer days without this item, then least loaded day, then earliest slot
      const dayOrder = [...Array(days).keys()].sort(
        (a, b) => Number(usedDays.has(a)) - Number(usedDays.has(b)) || load(a) - load(b) || a - b,
      );
      let placed = false;
      // prefer a normal day (09:00 onward), only then use the early slots
      const pref = clamp(18, lo, hi);
      const slotOrder = [...Array(hi - pref).keys()].map((i) => pref + i).concat([...Array(pref - lo).keys()].map((i) => lo + i));
      for (const d of dayOrder) {
        for (const s of slotOrder) {
          if (free(week, d, s, item.duration)) {
            const p: Placement = { id: uid(), itemId: item.id, day: d, start: s, week };
            mark(p, item.duration);
            created.push(p);
            usedDays.add(d);
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
      if (!placed) failed++;
    }
  }
  if (!created.length) return toast(failed ? `No free space for ${failed} block${failed > 1 ? 's' : ''}` : 'Everything is already placed ✓');
  commit(() => plan.placements.push(...created));
  toast(`Packed ${created.length} block${created.length > 1 ? 's' : ''}${failed ? ` · ${failed} didn’t fit` : ''}`);
}

// ───────────────────────── Plans ─────────────────────────
export function switchPlan(id: string) {
  app.activePlanId = id;
  ui.selectedId = null;
  ui.editor = null;
}
export function createPlan(name = 'New plan') {
  const p = newPlan(name);
  p.settings = { ...getPlan().settings };
  commit(() => app.plans.push(p));
  switchPlan(p.id);
}
export function duplicatePlan() {
  const src = $state.snapshot(getPlan()) as Plan;
  const p: Plan = { ...structuredClone(src), id: uid(), name: src.name + ' copy' };
  commit(() => app.plans.push(p));
  switchPlan(p.id);
}
export function renamePlan(name: string) {
  const plan = getPlan();
  if (name.trim() && name !== plan.name) commit(() => (plan.name = name.trim()));
}
export function deletePlan(id: string) {
  commit(() => {
    app.plans = app.plans.filter((p) => p.id !== id);
    if (!app.plans.length) app.plans.push(newPlan());
  });
  if (!app.plans.some((p) => p.id === app.activePlanId)) switchPlan(app.plans[0].id);
}

// ───────────────────────── Import / export ─────────────────────────
export function exportJSON(all: boolean): string {
  const data = $state.snapshot(app) as Store;
  if (!all) data.plans = data.plans.filter((p) => p.id === app.activePlanId);
  return JSON.stringify({ app: 'weektris', version: 1, plans: data.plans }, null, 2);
}

export function importJSON(text: string) {
  let data: { plans?: Plan[] };
  try {
    data = JSON.parse(text);
  } catch {
    return toast('That file isn’t valid JSON');
  }
  const plans = (data.plans ?? []).filter((p) => p && Array.isArray(p.items) && Array.isArray(p.placements));
  if (!plans.length) return toast('No Weektris plans found in that file');
  commit(() => {
    for (const p of plans) {
      if (app.plans.some((x) => x.id === p.id)) p.id = uid();
      if (app.plans.some((x) => x.name === p.name)) p.name += ' (imported)';
      p.settings = Object.assign({ days: 5, startHour: 7, endHour: 22, abEnabled: false }, p.settings);
      app.plans.push(p);
    }
  });
  switchPlan(plans[0].id);
  toast(`Imported ${plans.length} plan${plans.length > 1 ? 's' : ''}`);
}

export function resetAll() {
  const p = newPlan();
  commit(() => {
    app.plans = [p];
    app.activePlanId = p.id;
  });
}

export function initWeek() {
  // open on the actual current A/B week
  if (getPlan().settings.abEnabled) app.viewWeek = currentABWeek(app.aWeekParity);
}

export function setHours(startHour: number, endHour: number) {
  const s = getPlan().settings;
  startHour = clamp(startHour, 0, 23);
  endHour = clamp(endHour, startHour + 1, 24);
  commit(() => Object.assign(s, { startHour, endHour }));
}

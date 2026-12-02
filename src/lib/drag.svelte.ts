import {
  commit, getPlan, itemById, moveItemInList, placeItem, placementById, removePlacement,
  ui, updatePlacement, type DragState,
} from './store.svelte';
import { clamp, pLen, uid } from './utils';

type GridHit = { day: number; pos: number; inside: boolean };
let gridHit: ((x: number, y: number) => GridHit | null) | null = null;
let listHit: ((x: number, y: number) => number | null) | null = null;
let trashEl: HTMLElement | null = null;

export const registerGrid = (fn: typeof gridHit) => (gridHit = fn);
export const registerList = (fn: typeof listHit) => (listHit = fn);
export const registerTrash = (el: HTMLElement | null) => (trashEl = el);

/** Insertion index shown in the sidebar while reordering */
export const listDrop = $state({ index: null as number | null });

let armed: null | {
  x: number;
  y: number;
  init: Omit<DragState, 'x' | 'y' | 'target' | 'copy' | 'overTrash'>;
  onClick?: () => void;
  immediate: boolean;
} = null;

/**
 * Arm a drag on pointerdown. It only becomes a drag after the pointer moves a few px,
 * otherwise `onClick` fires on release — so click and drag can share one element.
 */
export function arm(e: PointerEvent, init: NonNullable<typeof armed>['init'], onClick?: () => void, immediate = false) {
  if (e.button !== 0) return;
  armed = { x: e.clientX, y: e.clientY, init, onClick, immediate };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp, { once: true });
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  if (immediate) begin(e);
}

function begin(e: PointerEvent) {
  if (!armed) return;
  ui.drag = { ...armed.init, x: e.clientX, y: e.clientY, target: null, copy: e.altKey, overTrash: false };
  ui.ctx = null;
  ui.editor = null;
  ui.create = null;
  const k = armed.init.kind;
  document.body.classList.add(k.startsWith('resize') ? 'resizing' : k === 'create' ? 'creating' : 'dragging');
  update(e.clientX, e.clientY, e.altKey);
}

function onMove(e: PointerEvent) {
  if (!armed) return;
  if (!ui.drag) {
    if (Math.hypot(e.clientX - armed.x, e.clientY - armed.y) < 4) return;
    begin(e);
  }
  update(e.clientX, e.clientY, e.altKey);
}

function onKey(e: KeyboardEvent) {
  if (!ui.drag) return;
  if (e.key === 'Escape') {
    e.stopPropagation();
    cleanup();
    return;
  }
  if (e.key === 'Alt') update(ui.drag.x, ui.drag.y, e.type === 'keydown');
}

function update(x: number, y: number, alt: boolean) {
  const d = ui.drag;
  if (!d) return;
  d.x = x;
  d.y = y;
  d.copy = alt && d.kind === 'move';
  const { startHour, endHour } = getPlan().settings;
  const lo = startHour * 2;
  const hi = endHour * 2;
  const hit = gridHit?.(x, y) ?? null;
  const p = d.placementId ? placementById(d.placementId) : undefined;

  d.overTrash = false;
  listDrop.index = null;
  switch (d.kind) {
    case 'new':
    case 'move': {
      if (hit?.inside) {
        const len = Math.min(d.len, hi - lo);
        const start = clamp(Math.floor(hit.pos) - d.grabOffset, lo, hi - len);
        d.target = { day: hit.day, start, len };
      } else {
        d.target = null;
        if (d.kind === 'move' && trashEl) {
          const r = trashEl.getBoundingClientRect();
          d.overTrash = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        }
        if (d.kind === 'new') listDrop.index = listHit?.(x, y) ?? null;
      }
      break;
    }
    case 'resize-bottom': {
      if (!p || !hit) break;
      const end = clamp(Math.round(hit.pos), p.start + 1, Math.max(hi, p.start + 1));
      d.target = { day: p.day, start: p.start, len: end - p.start };
      break;
    }
    case 'resize-top': {
      if (!p || !hit) break;
      const end = p.start + pLen(p, itemById(p.itemId));
      const start = clamp(Math.round(hit.pos), Math.min(lo, end - 1), end - 1);
      d.target = { day: p.day, start, len: end - start };
      break;
    }
    case 'create': {
      if (!d.anchor || !hit) break;
      const cur = clamp(Math.floor(hit.pos), lo, hi - 1);
      const a = d.anchor.slot;
      d.target = { day: d.anchor.day, start: Math.min(a, cur), len: Math.abs(cur - a) + 1 };
      break;
    }
  }
}

function onUp() {
  const d = ui.drag;
  const a = armed;
  cleanup();
  if (!d) {
    a?.onClick?.();
    return;
  }
  const t = d.target;
  switch (d.kind) {
    case 'new':
      if (t && d.itemId) placeItem(d.itemId, t.day, t.start, t.len);
      else if (d.itemId && listDrop.index !== null) moveItemInList(d.itemId, listDrop.index);
      break;
    case 'move': {
      if (!d.placementId) break;
      if (d.overTrash) removePlacement(d.placementId);
      else if (t) {
        const p = placementById(d.placementId);
        if (!p) break;
        if (d.copy) {
          const np = { ...$state.snapshot(p), id: uid(), day: t.day, start: t.start };
          commit(() => getPlan().placements.push(np));
          ui.selectedId = np.id;
        } else if (p.day !== t.day || p.start !== t.start) updatePlacement(p.id, { day: t.day, start: t.start });
      }
      break;
    }
    case 'resize-top':
    case 'resize-bottom':
      if (t && d.placementId) updatePlacement(d.placementId, { start: t.start, len: t.len });
      break;
    case 'create':
      if (t) ui.create = t;
      break;
  }
  listDrop.index = null;
}

function cleanup() {
  armed = null;
  ui.drag = null;
  document.body.classList.remove('dragging', 'resizing', 'creating');
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('keyup', onKey);
}

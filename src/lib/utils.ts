import type { Item, Placement, PlacementWeek, WeekId } from './types';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const PALETTE: Record<string, string> = {
  red: '#ef4444',
  orange: '#f97316',
  amber: '#f59e0b',
  yellow: '#eab308',
  lime: '#84cc16',
  green: '#22c55e',
  emerald: '#10b981',
  teal: '#14b8a6',
  cyan: '#06b6d4',
  sky: '#0ea5e9',
  blue: '#3b82f6',
  indigo: '#6366f1',
  violet: '#8b5cf6',
  purple: '#a855f7',
  fuchsia: '#d946ef',
  pink: '#ec4899',
  rose: '#f43f5e',
  brown: '#a16207',
  slate: '#64748b',
};
export const PALETTE_KEYS = Object.keys(PALETTE);

export const colorHex = (c: string) => PALETTE[c] ?? (/^#[0-9a-f]{3,8}$/i.test(c) ? c : '#6366f1');

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const pLen = (p: Placement, item: Item | undefined) => p.len ?? item?.duration ?? 2;

export function fmtSlot(slot: number, clock24: boolean): string {
  const h = Math.floor(slot / 2) % 24;
  const m = slot % 2 ? '30' : '00';
  if (slot === 48) return clock24 ? '24:00' : '12am';
  if (clock24) return `${h}:${m}`;
  const hh = h % 12 === 0 ? 12 : h % 12;
  const ap = h < 12 ? 'a' : 'p';
  return m === '00' ? `${hh}${ap}` : `${hh}:${m}${ap}`;
}

export function fmtDur(slots: number): string {
  const h = Math.floor(slots / 2);
  const half = slots % 2 === 1;
  if (h === 0) return '30m';
  return half ? `${h}.5h` : `${h}h`;
}

export function fmtHours(slots: number): string {
  const h = slots / 2;
  return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
}

export const visibleIn = (w: PlacementWeek, view: WeekId) => w === 'AB' || w === view;

/** ISO-8601 week number of a date. */
export function isoWeek(d = new Date()): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
}

export function currentABWeek(parity: 'odd' | 'even', d = new Date()): WeekId {
  const odd = isoWeek(d) % 2 === 1;
  return (parity === 'odd') === odd ? 'A' : 'B';
}

/** Monday-based weekday index, 0..6 */
export const todayIndex = (d = new Date()) => (d.getDay() + 6) % 7;

// ───────────────────────── Quick-add parser ─────────────────────────
export interface ParsedItem {
  name: string;
  duration?: number;
  target?: number;
  color?: string;
  scope?: 'both' | 'single';
}

/**
 * Parses e.g. "Gym 1.5h x3 #green @A"
 *  duration: 2h, 1.5h, 90m, 1h30, 45m (rounded to 30m)
 *  target:   x3 / ×3 / 3x
 *  color:    #green / #f0a / #ff8800
 *  scope:    @1 / @single (one week only), @2 / @both
 */
export function parseQuick(input: string): ParsedItem | null {
  const tokens = input.trim().split(/\s+/).filter(Boolean);
  const out: ParsedItem = { name: '' };
  const nameParts: string[] = [];
  for (const tok of tokens) {
    let m: RegExpMatchArray | null;
    if ((m = tok.match(/^(\d+(?:[.,]\d+)?)h(?:(\d+)m?)?$/i))) {
      const mins = parseFloat(m[1].replace(',', '.')) * 60 + (m[2] ? parseInt(m[2]) : 0);
      out.duration = Math.max(1, Math.round(mins / 30));
    } else if ((m = tok.match(/^(\d+)(?:m|min)$/i))) {
      out.duration = Math.max(1, Math.round(parseInt(m[1]) / 30));
    } else if ((m = tok.match(/^[x×](\d+)$/i) || tok.match(/^(\d+)[x×]$/i))) {
      out.target = Math.max(1, parseInt(m[1]));
    } else if ((m = tok.match(/^#([a-z]+|[0-9a-f]{3}|[0-9a-f]{6})$/i))) {
      const k = m[1].toLowerCase();
      const key = PALETTE_KEYS.find((p) => p === k) ?? PALETTE_KEYS.find((p) => p.startsWith(k));
      if (key) out.color = key;
      else if (/^[0-9a-f]+$/i.test(k)) out.color = '#' + k;
      else nameParts.push(tok);
    } else if ((m = tok.match(/^@(single|one|1|a|b|both|ab|2)$/i))) {
      const k = m[1].toLowerCase();
      out.scope = ['both', 'ab', '2'].includes(k) ? 'both' : 'single';
    } else nameParts.push(tok);
  }
  out.name = nameParts.join(' ');
  return out.name ? out : null;
}

// ───────────────────────── Overlap layout ─────────────────────────
export interface LaidOut {
  id: string;
  col: number;
  cols: number;
}

/** Classic calendar column packing for a single day. */
export function layoutDay(blocks: { id: string; start: number; end: number }[]): Map<string, LaidOut> {
  const res = new Map<string, LaidOut>();
  const sorted = [...blocks].sort((a, b) => a.start - b.start || b.end - a.end);
  let cluster: { id: string; start: number; end: number; col: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const cols = Math.max(0, ...cluster.map((c) => c.col)) + 1;
    for (const c of cluster) res.set(c.id, { id: c.id, col: c.col, cols });
    cluster = [];
  };
  for (const b of sorted) {
    if (b.start >= clusterEnd && cluster.length) flush();
    const used = new Set(cluster.filter((c) => c.end > b.start).map((c) => c.col));
    let col = 0;
    while (used.has(col)) col++;
    cluster.push({ ...b, col });
    clusterEnd = Math.max(clusterEnd, b.end);
  }
  if (cluster.length) flush();
  return res;
}

export function download(name: string, data: Blob | string, type = 'application/json') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

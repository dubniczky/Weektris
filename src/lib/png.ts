import { app, getPlan, itemById, viewWeek, visiblePlacements } from './store.svelte';
import { DAY_SHORT, colorHex, download, fmtSlot, layoutDay, pLen } from './utils';

/** Renders the current week to a PNG without any DOM-capture dependency. */
export function exportPNG() {
  const plan = getPlan();
  const { days, startHour, endHour, abEnabled } = plan.settings;
  const lo = startHour * 2;
  const rows = (endHour - startHour) * 2;
  const rowH = 18;
  const gutter = 48;
  const headH = 52;
  const colW = days === 7 ? 170 : 220;
  const W = gutter + colW * days + 16;
  const H = headH + rows * rowH + 16;
  const dpr = 2;
  const cv = document.createElement('canvas');
  cv.width = W * dpr;
  cv.height = H * dpr;
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  const font = (w: number, s: number) => `${w} ${s}px Inter, system-ui, -apple-system, Segoe UI, sans-serif`;

  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#0f172a';
  g.font = font(700, 15);
  g.fillText(plan.name + (abEnabled ? ` · Week ${viewWeek()}` : ''), 12, 20);

  // day headers
  g.font = font(600, 12);
  g.fillStyle = '#475569';
  for (let d = 0; d < days; d++) g.fillText(DAY_SHORT[d], gutter + d * colW + 6, headH - 10);

  // grid
  for (let r = 0; r <= rows; r++) {
    const y = headH + r * rowH;
    g.strokeStyle = (lo + r) % 2 === 0 ? '#e2e8f0' : '#f1f5f9';
    g.beginPath();
    g.moveTo(gutter, y + 0.5);
    g.lineTo(gutter + colW * days, y + 0.5);
    g.stroke();
    if ((lo + r) % 2 === 0 && r < rows) {
      g.fillStyle = '#94a3b8';
      g.font = font(500, 10);
      g.fillText(fmtSlot(lo + r, app.clock24), 8, y + 11);
    }
  }
  for (let d = 0; d <= days; d++) {
    g.strokeStyle = '#e2e8f0';
    g.beginPath();
    g.moveTo(gutter + d * colW + 0.5, headH);
    g.lineTo(gutter + d * colW + 0.5, headH + rows * rowH);
    g.stroke();
  }

  // blocks
  const ps = visiblePlacements();
  for (let d = 0; d < days; d++) {
    const dayPs = ps.filter((p) => p.day === d);
    const lay = layoutDay(dayPs.map((p) => ({ id: p.id, start: p.start, end: p.start + pLen(p, itemById(p.itemId)) })));
    for (const p of dayPs) {
      const it = itemById(p.itemId);
      if (!it) continue;
      const len = pLen(p, it);
      const s = Math.max(p.start, lo);
      const e = Math.min(p.start + len, endHour * 2);
      if (e <= s) continue;
      const L = lay.get(p.id)!;
      const cw = (colW - 4) / L.cols;
      const x = gutter + d * colW + 2 + L.col * cw;
      const y = headH + (s - lo) * rowH + 1;
      const h = (e - s) * rowH - 2;
      const c = colorHex(it.color);
      g.fillStyle = c + '33';
      roundRect(g, x, y, cw - 2, h, 4);
      g.fill();
      g.fillStyle = c;
      g.fillRect(x, y, 3, h);
      g.save();
      g.beginPath();
      g.rect(x + 5, y, cw - 9, h);
      g.clip();
      g.fillStyle = '#0f172a';
      g.font = font(600, 11);
      g.fillText(it.name, x + 7, y + 13);
      if (h > 28) {
        g.fillStyle = '#475569';
        g.font = font(400, 10);
        g.fillText(`${fmtSlot(p.start, app.clock24)}–${fmtSlot(p.start + len, app.clock24)}`, x + 7, y + 26);
      }
      g.restore();
    }
  }
  cv.toBlob((b) => b && download(`${plan.name.replace(/[^\w-]+/g, '_')}.png`, b));
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

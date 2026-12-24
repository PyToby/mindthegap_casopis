export type ChartTypeName = 'column' | 'bar' | 'line' | 'pie';

export type ChartSpec = {
  type: ChartTypeName;
  donut: boolean;
  caption: string;
  labels: string[];
  values: number[];
};

export const CHART_TYPES: ChartTypeName[] = ['column', 'bar', 'line', 'pie'];

export const CHART_TYPE_LABELS: Record<ChartTypeName, string> = {
  column: 'Sloupcový',
  bar: 'Vodorovný',
  line: 'Čárový',
  pie: 'Koláčový',
};

const CHART_PALETTE_SIZE = 6;
const MAX_BARS = 24;
const MAX_PIE_SLICES = 12;

function esc(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripDiacritics(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function chartTypeToken(spec: Pick<ChartSpec, 'type' | 'donut'>): string {
  return spec.type === 'pie' && spec.donut ? 'donut' : spec.type;
}

export function chartKindLabel(spec: Pick<ChartSpec, 'type' | 'donut'>): string {
  if (spec.type === 'pie') return spec.donut ? 'Prstencový graf' : 'Koláčový graf';
  return `${CHART_TYPE_LABELS[spec.type]} graf`;
}

export function parseChartTypeToken(token: string): { type: ChartTypeName; donut: boolean } | null {
  const t = stripDiacritics(token.trim().toLowerCase());
  const map: Record<string, { type: ChartTypeName; donut: boolean }> = {
    column: { type: 'column', donut: false },
    sloupce: { type: 'column', donut: false },
    sloupcovy: { type: 'column', donut: false },
    bar: { type: 'bar', donut: false },
    pruhy: { type: 'bar', donut: false },
    pruhovy: { type: 'bar', donut: false },
    vodorovny: { type: 'bar', donut: false },
    line: { type: 'line', donut: false },
    cara: { type: 'line', donut: false },
    carovy: { type: 'line', donut: false },
    spojnicovy: { type: 'line', donut: false },
    pie: { type: 'pie', donut: false },
    kolac: { type: 'pie', donut: false },
    kolacovy: { type: 'pie', donut: false },
    vysecovy: { type: 'pie', donut: false },
    donut: { type: 'pie', donut: true },
    prstenec: { type: 'pie', donut: true },
    prstencovy: { type: 'pie', donut: true },
  };
  return map[t] ?? null;
}

export function parseChartValue(raw: string): number | null {
  const cleaned = raw.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!/^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 1e6) / 1e6;
}

type ChartRow = { label: string; value: number };

function assembleChart(
  header: { type: ChartTypeName; donut: boolean },
  caption: string,
  rows: ChartRow[],
): ChartSpec | null {
  const maxRows = header.type === 'pie' ? MAX_PIE_SLICES : MAX_BARS;
  const labels: string[] = [];
  const values: number[] = [];
  for (const row of rows) {
    if (labels.length >= maxRows) break;
    const label = row.label.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!label) continue;
    if (!Number.isFinite(row.value)) continue;
    if (header.type === 'pie' && row.value < 0) continue;
    labels.push(label);
    values.push(Math.round(row.value * 1e6) / 1e6);
  }
  if (labels.length === 0) return null;
  return {
    type: header.type,
    donut: header.type === 'pie' && header.donut,
    caption: caption.trim().replace(/\s+/g, ' ').slice(0, 120),
    labels,
    values,
  };
}

/** Build a chart spec from markup rows: [label, value] cell pairs. */
export function chartSpecFromCells(token: string, caption: string, cells: string[][]): ChartSpec | null {
  const header = parseChartTypeToken(token);
  if (!header) return null;
  const rows: ChartRow[] = [];
  for (const cell of cells) {
    const label = cell[0] ?? '';
    const rawValue = cell[1] ?? '';
    const value = parseChartValue(rawValue);
    if (!label.trim() || value === null) continue;
    rows.push({ label, value });
  }
  return assembleChart(header, caption, rows);
}

/** Validate and normalise the JSON stored in article_blocks.data. */
export function normalizeChartSpec(data: unknown): ChartSpec | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const type = d.type;
  if (type !== 'column' && type !== 'bar' && type !== 'line' && type !== 'pie') return null;
  const rawLabels = Array.isArray(d.labels) ? d.labels : [];
  const rawValues = Array.isArray(d.values) ? d.values : [];
  const rows: ChartRow[] = [];
  const n = Math.min(rawLabels.length, rawValues.length);
  for (let i = 0; i < n; i++) {
    const label = typeof rawLabels[i] === 'string' ? (rawLabels[i] as string) : '';
    const value = typeof rawValues[i] === 'number' ? (rawValues[i] as number) : NaN;
    if (!label.trim() || !Number.isFinite(value)) continue;
    rows.push({ label, value });
  }
  const caption = typeof d.caption === 'string' ? (d.caption as string) : '';
  return assembleChart({ type, donut: type === 'pie' && d.donut === true }, caption, rows);
}

/** Serializable markup lines for the editor textarea and the database body text. */
export function chartToLines(spec: ChartSpec): string[] {
  const lines = [`Graf: ${chartTypeToken(spec)}${spec.caption ? ` | ${spec.caption}` : ''}`];
  spec.labels.forEach((label, idx) => {
    lines.push(`| ${label.replace(/\|/g, '\\|')} | ${spec.values[idx]} |`);
  });
  return lines;
}

/* ---------- number formatting ---------- */

export function fmtChartNumber(n: number): string {
  const rounded = Math.round(Math.abs(n) * 100) / 100;
  const [intPart, dec] = String(rounded).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return (n < 0 ? '\u2212' : '') + (dec ? `${grouped},${dec}` : grouped);
}

function cut(s: string, max: number): string {
  const t = s.trim();
  if (t.length <= max) return t;
  return t.slice(0, Math.max(1, max - 1)).trimEnd() + '…';
}

function niceStep(range: number, target: number): number {
  const raw = range / target;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / pow;
  const mult = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return mult * pow;
}

type Frame = { lo: number; hi: number; ticks: number[] };

function buildFrame(values: number[]): Frame {
  const dMin = Math.min(...values);
  const dMax = Math.max(...values);
  const lo = Math.min(0, dMin);
  let hi = Math.max(0, dMax);
  if (hi === lo) hi = lo + 1;
  const step = niceStep(hi - lo, 4);
  const niceLo = Math.floor(lo / step + 1e-9) * step;
  const niceHi = Math.ceil(hi / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = niceLo, guard = 0; v <= niceHi + step * 0.001 && guard < 30; v += step, guard++) {
    ticks.push(Math.round(v / step) * step);
  }
  return { lo: niceLo, hi: niceHi, ticks };
}

function gridLine(x1: number, y1: number, x2: number, y2: number, strong: boolean): string {
  return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--edge)" stroke-opacity="${strong ? '.5' : '.16'}" stroke-width="${strong ? 1.5 : 1}"/>`;
}

function tickText(x: number, y: number, anchor: string, value: number): string {
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="11" font-weight="600" fill="var(--ink)" opacity=".62">${esc(fmtChartNumber(value))}</text>`;
}

/* ---------- renderers ---------- */

function renderColumn(spec: ChartSpec): string {
  const W = 720;
  const H = 400;
  const padL = 56;
  const padR = 20;
  const padT = 32;
  const n = spec.values.length;
  const slot = (W - padL - padR) / n;
  const narrow = slot < 46;
  const padB = narrow ? 78 : 60;
  const plotH = H - padT - padB;
  const frame = buildFrame(spec.values);
  const X = (i: number) => padL + slot * (i + 0.5);
  const Y = (v: number) => padT + plotH * ((frame.hi - v) / (frame.hi - frame.lo));
  const y0 = Y(0);
  const parts: string[] = [];

  for (const t of frame.ticks) {
    const y = Y(t);
    const strong = t === 0 && frame.lo < 0;
    parts.push(gridLine(padL, y, W - padR, y, strong));
    parts.push(tickText(padL - 10, y + 4, 'end', t));
  }

  const bw = Math.min(62, Math.max(3, slot * 0.6));
  const showValues = n <= 12;
  spec.values.forEach((v, i) => {
    const x = X(i) - bw / 2;
    const top = Math.min(Y(v), y0);
    const h = Math.abs(Y(v) - y0);
    const step = Math.min(i, 12);
    parts.push(`<g><title>${esc(spec.labels[i])}: ${esc(fmtChartNumber(v))}</title>`);
    if (h > 0.2) {
      parts.push(
        `<rect class="chart-col" style="--i:${step};transform-origin:${X(i).toFixed(1)}px ${y0.toFixed(1)}px" x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="var(--blue)"/>`,
      );
      if (showValues) {
        const ty = v >= 0 ? top - 7 : top + h + 14;
        parts.push(
          `<text class="chart-mark chart-value" style="--i:${step}" x="${X(i).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink)">${esc(fmtChartNumber(v))}</text>`,
        );
      }
    }
    parts.push('</g>');
  });

  const labY = H - padB + (narrow ? 18 : 24);
  const maxLen = n <= 6 ? 14 : 11;
  spec.labels.forEach((label, i) => {
    const text = esc(cut(label, maxLen));
    const x = X(i);
    if (narrow) {
      parts.push(
        `<text x="${(x + 5).toFixed(1)}" y="${labY}" text-anchor="end" font-size="11" font-weight="600" fill="var(--ink)" opacity=".72" transform="rotate(-38 ${(x + 5).toFixed(1)} ${labY})">${text}</text>`,
      );
    } else {
      parts.push(
        `<text x="${x.toFixed(1)}" y="${labY}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink)" opacity=".72">${text}</text>`,
      );
    }
  });

  return wrapper(spec, W, H, parts.join(''));
}

function renderLine(spec: ChartSpec): string {
  const W = 720;
  const H = 400;
  const padL = 56;
  const padR = 20;
  const padT = 32;
  const n = spec.values.length;
  const slot = (W - padL - padR) / n;
  const narrow = slot < 46;
  const padB = narrow ? 78 : 60;
  const plotH = H - padT - padB;
  const frame = buildFrame(spec.values);
  const X = (i: number) => padL + slot * (i + 0.5);
  const Y = (v: number) => padT + plotH * ((frame.hi - v) / (frame.hi - frame.lo));
  const y0 = Y(0);
  const parts: string[] = [];

  for (const t of frame.ticks) {
    const y = Y(t);
    const strong = t === 0 && frame.lo < 0;
    parts.push(gridLine(padL, y, W - padR, y, strong));
    parts.push(tickText(padL - 10, y + 4, 'end', t));
  }

  const pts = spec.values.map((v, i) => ({ x: X(i), y: Y(v), v }));
  if (pts.length > 1) {
    const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const area = `${pts[0].x.toFixed(1)},${y0.toFixed(1)} ${line} ${pts[pts.length - 1].x.toFixed(1)},${y0.toFixed(1)}`;
    parts.push(`<polygon class="chart-mark chart-area" points="${area}" fill="var(--blue)" fill-opacity=".1"/>`);
    parts.push(
      `<polyline class="chart-line" pathLength="1" points="${line}" fill="none" stroke="var(--blue)" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>`,
    );
  }

  const showValues = n <= 12;
  pts.forEach((p, i) => {
    const step = Math.min(i, 12);
    parts.push(`<g><title>${esc(spec.labels[i])}: ${esc(fmtChartNumber(p.v))}</title>`);
    parts.push(
      `<circle class="chart-mark chart-dot" style="--i:${step}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.8" fill="var(--paper)" stroke="var(--blue)" stroke-width="3"/>`,
    );
    if (showValues) {
      parts.push(
        `<text class="chart-mark chart-value" style="--i:${step}" x="${p.x.toFixed(1)}" y="${(p.y - 12).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink)">${esc(fmtChartNumber(p.v))}</text>`,
      );
    }
    parts.push('</g>');
  });

  const labY = H - padB + (narrow ? 18 : 24);
  const maxLen = n <= 6 ? 14 : 11;
  spec.labels.forEach((label, i) => {
    const text = esc(cut(label, maxLen));
    const x = X(i);
    if (narrow) {
      parts.push(
        `<text x="${(x + 5).toFixed(1)}" y="${labY}" text-anchor="end" font-size="11" font-weight="600" fill="var(--ink)" opacity=".72" transform="rotate(-38 ${(x + 5).toFixed(1)} ${labY})">${text}</text>`,
      );
    } else {
      parts.push(
        `<text x="${x.toFixed(1)}" y="${labY}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink)" opacity=".72">${text}</text>`,
      );
    }
  });

  return wrapper(spec, W, H, parts.join(''));
}

function renderBar(spec: ChartSpec): string {
  const W = 720;
  const n = spec.values.length;
  const rowH = n <= 5 ? 48 : n <= 8 ? 38 : n <= 12 ? 30 : 24;
  const padT = 16;
  const padB = 34;
  const padL = 148;
  const padR = 72;
  const H = padT + n * rowH + padB;
  const plotW = W - padL - padR;
  const frame = buildFrame(spec.values);
  const X = (v: number) => padL + plotW * ((v - frame.lo) / (frame.hi - frame.lo));
  const x0 = X(0);
  const barH = Math.min(26, Math.max(8, rowH * 0.56));
  const parts: string[] = [];

  for (const t of frame.ticks) {
    const x = X(t);
    const strong = t === 0 && frame.lo < 0;
    parts.push(gridLine(x, padT, x, padT + n * rowH, strong));
    parts.push(tickText(x, H - 12, 'middle', t));
  }

  spec.values.forEach((v, i) => {
    const cy = padT + rowH * (i + 0.5);
    const y = cy - barH / 2;
    const bx = Math.min(x0, X(v));
    const bw = Math.abs(X(v) - x0);
    const step = Math.min(i, 12);
    parts.push(
      `<text x="${padL - 12}" y="${(cy + 4).toFixed(1)}" text-anchor="end" font-size="12" font-weight="600" fill="var(--ink)">${esc(cut(spec.labels[i], 17))}</text>`,
    );
    parts.push(`<g><title>${esc(spec.labels[i])}: ${esc(fmtChartNumber(v))}</title>`);
    if (bw > 0.2) {
      parts.push(
        `<rect class="chart-hbar" style="--i:${step};transform-origin:${x0.toFixed(1)}px ${cy.toFixed(1)}px" x="${bx.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${barH.toFixed(1)}" fill="var(--blue)"/>`,
      );
      const label = esc(fmtChartNumber(v));
      const valueAttrs = `class="chart-mark chart-value chart-value-side" style="--i:${step}" y="${(cy + 4).toFixed(1)}" font-size="11" font-weight="700"`;
      if (v >= 0) {
        parts.push(
          `<text ${valueAttrs} x="${Math.min(X(v) + 8, W - 4).toFixed(1)}" fill="var(--ink)">${label}</text>`,
        );
      } else if (bw > 46) {
        parts.push(`<text ${valueAttrs} x="${(X(v) + 8).toFixed(1)}" fill="var(--paper)">${label}</text>`);
      } else {
        parts.push(`<text ${valueAttrs} x="${(x0 + 8).toFixed(1)}" fill="var(--ink)">${label}</text>`);
      }
    }
    parts.push('</g>');
  });

  return wrapper(spec, W, H, parts.join(''));
}

function renderPie(spec: ChartSpec): string {
  const W = 720;
  const H = 320;
  const cx = 160;
  const cy = 160;
  const R = 118;
  const RIN = spec.donut ? 72 : 0;
  const parts: string[] = [];
  const entries = spec.labels
    .map((label, i) => ({ label, value: Math.max(0, spec.values[i] ?? 0) }))
    .filter((e) => e.value > 0);
  const total = entries.reduce((sum, e) => sum + e.value, 0);

  if (total <= 0) {
    return wrapper(
      spec,
      W,
      H,
      `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="14" font-weight="600" fill="var(--ink)" opacity=".6">Žádná data k zobrazení</text>`,
    );
  }

  const f = (v: number) => v.toFixed(2);
  let angle = -Math.PI / 2;
  entries.forEach((e, i) => {
    const frac = e.value / total;
    const a1 = angle + frac * Math.PI * 2;
    const fill = `var(--chart-${(i % CHART_PALETTE_SIZE) + 1})`;
    const pct = Math.round(frac * 100);
    parts.push(`<g><title>${esc(e.label)}: ${esc(fmtChartNumber(e.value))} (${pct} %)</title>`);
    if (frac >= 0.9999) {
      if (RIN > 0) {
        const d = `M ${f(cx)} ${f(cy - R)} A ${R} ${R} 0 1 1 ${f(cx)} ${f(cy + R)} A ${R} ${R} 0 1 1 ${f(cx)} ${f(cy - R)} Z M ${f(cx)} ${f(cy - RIN)} A ${RIN} ${RIN} 0 1 1 ${f(cx)} ${f(cy + RIN)} A ${RIN} ${RIN} 0 1 1 ${f(cx)} ${f(cy - RIN)} Z`;
        parts.push(`<path class="chart-mark chart-slice" style="--i:${i}" d="${d}" fill="${fill}" fill-rule="evenodd" stroke="var(--paper)" stroke-width="3"/>`);
      } else {
        parts.push(`<circle class="chart-mark chart-slice" style="--i:${i}" cx="${cx}" cy="${cy}" r="${R}" fill="${fill}" stroke="var(--paper)" stroke-width="3"/>`);
      }
    } else {
      const ox0 = cx + Math.cos(angle) * R;
      const oy0 = cy + Math.sin(angle) * R;
      const ox1 = cx + Math.cos(a1) * R;
      const oy1 = cy + Math.sin(a1) * R;
      const large = frac > 0.5 ? 1 : 0;
      let d: string;
      if (RIN > 0) {
        const ix0 = cx + Math.cos(angle) * RIN;
        const iy0 = cy + Math.sin(angle) * RIN;
        const ix1 = cx + Math.cos(a1) * RIN;
        const iy1 = cy + Math.sin(a1) * RIN;
        d = `M ${f(ox0)} ${f(oy0)} A ${R} ${R} 0 ${large} 1 ${f(ox1)} ${f(oy1)} L ${f(ix1)} ${f(iy1)} A ${RIN} ${RIN} 0 ${large} 0 ${f(ix0)} ${f(iy0)} Z`;
      } else {
        d = `M ${f(cx)} ${f(cy)} L ${f(ox0)} ${f(oy0)} A ${R} ${R} 0 ${large} 1 ${f(ox1)} ${f(oy1)} Z`;
      }
      parts.push(`<path class="chart-mark chart-slice" style="--i:${i}" d="${d}" fill="${fill}" stroke="var(--paper)" stroke-width="3" stroke-linejoin="round"/>`);
    }
    parts.push('</g>');
    angle = a1;
  });

  if (RIN > 0) {
    parts.push(`<g class="chart-mark chart-total" style="--i:${entries.length}">`);
    parts.push(
      `<text x="${cx}" y="${cy + 2}" text-anchor="middle" font-size="24" font-weight="800" font-family="var(--sans)" letter-spacing="-.02em" fill="var(--ink)">${esc(fmtChartNumber(total))}</text>`,
    );
    parts.push(
      `<text x="${cx}" y="${cy + 22}" text-anchor="middle" font-size="10" font-weight="700" letter-spacing=".08em" fill="var(--ink)" opacity=".6">CELKEM</text>`,
    );
    parts.push('</g>');
  }

  const twoCol = entries.length > 8;
  const rowsPerCol = twoCol ? Math.ceil(entries.length / 2) : entries.length;
  const rowH = Math.min(30, Math.max(18, 264 / Math.max(1, rowsPerCol)));
  const top = cy - (rowsPerCol * rowH) / 2 + rowH / 2;
  entries.forEach((e, i) => {
    const col = twoCol ? Math.floor(i / rowsPerCol) : 0;
    const row = twoCol ? i % rowsPerCol : i;
    const lx = twoCol ? (col === 0 ? 312 : 516) : 336;
    const ly = top + row * rowH;
    const pct = Math.round((e.value / total) * 100);
    const label = esc(cut(e.label, twoCol ? 10 : 28));
    parts.push(
      `<rect class="chart-mark chart-legend" style="--i:${i}" x="${lx}" y="${(ly - 11).toFixed(1)}" width="12" height="12" fill="var(--chart-${(i % CHART_PALETTE_SIZE) + 1})"/>`,
    );
    parts.push(
      `<text class="chart-mark chart-legend" style="--i:${i}" x="${lx + 20}" y="${ly.toFixed(1)}" font-size="${twoCol ? 11 : 12}" font-weight="600" font-family="var(--sans)" fill="var(--ink)">${label} <tspan font-family="var(--mono)" font-size="10.5" font-weight="600" opacity=".62">${pct}\u00a0%</tspan></text>`,
    );
  });

  return wrapper(spec, W, H, parts.join(''));
}

function wrapper(spec: ChartSpec, width: number, height: number, inner: string): string {
  const label = spec.caption ? `${chartKindLabel(spec)}: ${spec.caption}` : chartKindLabel(spec);
  return `<svg class="chart-svg chart-type-${spec.type}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg" font-family="var(--mono)"><title>${esc(label)}</title>${inner}</svg>`;
}

export function renderChartSvg(spec: ChartSpec): string {
  switch (spec.type) {
    case 'bar':
      return renderBar(spec);
    case 'line':
      return renderLine(spec);
    case 'pie':
      return renderPie(spec);
    default:
      return renderColumn(spec);
  }
}

/** Complete figure for the public article page, including an accessible data table. */
export function renderChartFigure(spec: ChartSpec): string {
  const caption = spec.caption ? `<strong class="chart-title">${esc(spec.caption)}</strong>` : '';
  const rows = spec.labels
    .map((label, i) => `<tr><td>${esc(label)}</td><td>${esc(fmtChartNumber(spec.values[i]))}</td></tr>`)
    .join('');
  const data = `<details class="chart-data"><summary>Zobrazit data</summary><table><thead><tr><th scope="col">Položka</th><th scope="col">Hodnota</th></tr></thead><tbody>${rows}</tbody></table></details>`;
  return `<figure class="chart" data-chart-kind="${chartTypeToken(spec)}"><figcaption class="chart-head"><span class="chart-kind">Graf · ${esc(chartKindLabel(spec))}</span>${caption}</figcaption><div class="chart-canvas">${renderChartSvg(spec)}</div><span class="chart-scroll-hint">Posuň graf do strany →</span>${data}</figure>`;
}

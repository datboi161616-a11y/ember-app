// Doctor report as printable HTML (turned into a PDF on the phone).
import type { Log, HormoneResult } from './model.ts';
import { describePin, isBleeding, localDate, worst, HORMONES } from './model.ts';
import { silhouetteSvg, pinColor, VIEW_W, VIEW_H } from './silhouette.ts';

const h = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

export function tally(items: string[]) {
  const t: Record<string, number> = {};
  for (const x of items) t[x] = (t[x] ?? 0) + 1;
  return Object.entries(t).sort((a, b) => b[1] - a[1]);
}

function bodyPanel(logs: Log[], side: 'front' | 'back') {
  const pins = logs.flatMap(l => l.pins).filter(p => p.side === side);
  const dots = pins.map(p => `<circle cx="${p.x}" cy="${p.y}" r="7" fill="${pinColor(p.level)}" fill-opacity="0.55"/>`).join('');
  return `<div class="body"><svg width="170" height="${(170 * VIEW_H) / VIEW_W}" viewBox="0 0 ${VIEW_W} ${VIEW_H}">${silhouetteSvg('#eee8ec', '#b9adb6')}${dots}</svg><div>${side === 'front' ? 'Front (her right on the left)' : 'Back'}</div></div>`;
}

export function reportHtml(all: Log[], hormones: HormoneResult[], from: string, to: string, birthControl: string) {
  const logs = all.filter(l => { const d = localDate(new Date(l.at)); return d >= from && d <= to; })
    .sort((a, b) => a.at.localeCompare(b.at));
  const days = [...new Set(logs.map(l => localDate(new Date(l.at))))];
  const dayWorst = (d: string) => Math.max(...logs.filter(l => localDate(new Date(l.at)) === d).map(worst));
  const bleedDays = days.filter(d => logs.some(l => localDate(new Date(l.at)) === d && isBleeding(l.bleeding)));
  const crampNoBlood = logs.filter(l => l.feelings.includes('Cramps') && !isBleeding(l.bleeding)).length;
  const areas = tally(logs.flatMap(l => [...new Set(l.pins.map(describePin))]));
  const areaAvg = (a: string) => {
    const lv = logs.flatMap(l => l.pins.filter(p => describePin(p) === a).map(p => p.level));
    return (lv.reduce((x, y) => x + y, 0) / lv.length).toFixed(1);
  };
  const list = (xs: [string, number][]) => xs.length ? xs.map(([k, n]) => `${h(k)} (${n})`).join(', ') : 'None logged';
  const hs = hormones.filter(x => x.date >= from && x.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const rows = logs.map(l => {
    const d = new Date(l.at);
    return `<tr><td>${fmtDay(localDate(d))}<br><span class="m">${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></td>
<td><b>${worst(l)}</b></td><td>${h(l.bleeding || '—')}${l.color ? `<br>${h(l.color)}` : ''}${l.texture.length ? `<br>${h(l.texture.join(', '))}` : ''}</td>
<td>${h(l.pins.map(p => `${describePin(p)} ${p.level}/10${p.feel.length ? ` (${p.feel.join(', ').toLowerCase()})` : ''}`).join('; '))}</td>
<td>${h([...l.feelings, l.other].filter(Boolean).join(', '))}</td>
<td>${h([...l.happenings, l.meds && `meds: ${l.meds}${l.helped ? ` (helped: ${l.helped})` : ''}`, l.note].filter(Boolean).join('; '))}</td></tr>`;
  }).join('');
  return `<html><head><meta charset="utf-8"><style>
body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#1d1a1f;font-size:10.5px;margin:0}
h1{font-size:20px;margin:0 0 3px}h2{font-size:13px;margin:16px 0 6px;border-bottom:1px solid #ddd;padding-bottom:3px}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #e2dde1;padding:3px 5px;text-align:left;vertical-align:top}th{background:#f4eff3}
.k{display:inline-block;margin:0 16px 6px 0}.k b{font-size:16px;display:block}.m{color:#777}
.bodies{display:flex;gap:24px}.body{text-align:center;color:#777}
</style></head><body>
<h1>Symptom log</h1>
<div class="m">${fmtDay(from)} – ${fmtDay(to)} · ${logs.length} check-ins on ${days.length} days · Hormonal birth control: ${h(birthControl || 'not recorded')}</div>
<h2>Overview</h2>
<span class="k"><b>${days.filter(d => dayWorst(d) >= 4).length}</b>days with pain 4+/10</span>
<span class="k"><b>${days.filter(d => dayWorst(d) >= 7).length}</b>days with pain 7+/10</span>
<span class="k"><b>${bleedDays.length}</b>days with bleeding</span>
<span class="k"><b>${crampNoBlood}</b>check-ins with cramps and no bleeding</span>
<span class="k"><b>${logs.filter(l => l.feelings.includes('Feeling fine')).length}</b>check-ins feeling fine</span>
<p><b>Most logged:</b> ${list(tally(logs.flatMap(l => l.feelings)).slice(0, 10))}</p>
<h2>Where it hurts</h2>
<div class="bodies">${bodyPanel(logs, 'front')}${bodyPanel(logs, 'back')}
<table style="width:auto;align-self:flex-start"><tr><th>Area</th><th>Check-ins</th><th>Avg /10</th></tr>${areas.map(([a, n]) => `<tr><td>${h(a)}</td><td>${n}</td><td>${areaAvg(a)}</td></tr>`).join('') || '<tr><td colspan="3">No pins placed</td></tr>'}</table></div>
${hs.length ? `<h2>Hormone readings</h2><table><tr><th>Date</th><th>Source</th>${HORMONES.map(x => `<th>${h(x.label)}<br><span class="m">${x.unit}</span></th>`).join('')}</tr>${hs.map(x => `<tr><td>${fmtDay(x.date)}</td><td>${h(x.source)}</td>${HORMONES.map(k => `<td>${x.values[k.key] ?? ''}</td>`).join('')}</tr>`).join('')}</table>` : ''}
<h2>Every check-in</h2>
<table><tr><th>When</th><th>Pain</th><th>Bleeding</th><th>Pain spots</th><th>Feeling</th><th>Context</th></tr>${rows}</table>
<p class="m">Recorded by the patient in the Ember app. Not a diagnostic tool.</p>
</body></html>`;
}

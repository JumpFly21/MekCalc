// Build a paginated .json sheet (and a PDF) from a plain text spec, laid out with the sizes the app renders,
// and check every result against the reference value written after "##" ("## ?" only prints it).
// usage: node scripts/build-sheet.mjs <spec.txt> <out.json> [out.pdf]
// Lines: H heading | T text | L label | blocks | M blocks | P plotted expression (or plot JSON) | F find block (JSON) | PAGE; blocks are split by " ;; "
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import { installSerializer } from '../helpers/serialize.js';
import { APP_URL } from '../helpers/app-url.js';

const [, , spec, out, pdf] = process.argv;
const settings = { decimals: 4, sci: 1e10, trim: true, paper: 'A4', orient: 'portrait', pageOrder: 'across', customOrder: [], showPages: true };
const PH = 263 * 96 / 25.4, PW = 180 * 96 / 25.4 - 40 /* fonts run a little wider in print */, X0 = 20, TOP = 20, GAP = 10;
const items = s => s.split(' ;; ').map(t => { const [src, ref] = t.split(' ## '); return { type: 'math', src: src.trim(), ref }; });
const rows = fs.readFileSync(spec, 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#')).map(l => {
  const k = l.split(' ', 1)[0], s = l.slice(k.length + 1);
  if (k === 'PAGE') return { k, b: [] };
  if (k === 'H') return { k, b: [{ type: 'heading', src: s }] };
  if (k === 'T') return { k, b: [{ type: 'text', src: s }] };
  if (k === 'L') { const [t, m] = s.split(' | '); return { k, b: [{ type: 'text', src: t }, ...items(m)] }; }
  if (k === 'P' && s.startsWith('{')) return { k, b: [{ type: 'plot', src: s }] };
  if (k === 'P') return { k, b: [{ type: 'plot', src: JSON.stringify({ y: [s], x: 'x', from: "0'mm", to: "a + b + c + 20'mm", auto: false, xunit: 'mm', size: 'M', n: 300 }) }] };
  if (k === 'F') return { k, b: [{ type: 'find', src: s }] };
  return { k, b: items(s) };
});
const flat = rows.flatMap(r => r.b);
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
await page.addInitScript(installSerializer);
await page.addInitScript(() => localStorage.setItem('engcalc.prefs.v1', JSON.stringify({ theme: 'light', view: { v: 2, mode: 'free', zoom: 1 } })));
await page.goto(APP_URL); await page.waitForFunction(() => window.EngCalc);
const load = async () => {
  const blocks = flat.map(({ type, x, y, src }) => ({ type, x, y, src }));
  await page.locator('#file').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'EngCalc', version: 1, settings, blocks })) });
  await page.waitForFunction(n => EngCalc.sheet.blocks.length === n && document.querySelectorAll('.blk').length === n, flat.length);
  await page.waitForTimeout(800);
  await page.waitForFunction(() => ![...document.querySelectorAll('.find-hd')].some(h => h.textContent.includes('Searching')));
  const size = await page.evaluate(() => EngCalc.sheet.blocks.map(b => { const e = document.querySelector(`.blk[data-id="${b.id}"]`); return { w: e.offsetWidth, h: e.offsetHeight, err: e.classList.contains('has-err') ? e.querySelector('.msg').textContent : '', cross: e.classList.contains('cross'), note: e.querySelector('.msg')?.title || '' }; }));
  return size;
};
// pass 1: one block per line, to measure; pass 2: rows flowed onto pages
flat.forEach((b, i) => { b.x = X0; b.y = 20 + i * 400; });
(await load()).forEach((s, i) => Object.assign(flat[i], s));
const up = v => Math.ceil(v / 10) * 10;
for (let i = 0; i < rows.length; i++) {                     // rows wider than the page continue on the next line
  const r = rows[i]; let x = X0;
  let k = r.b.findIndex(b => { x = up(x + b.w + GAP); return x - GAP > PW; });
  const width = bs => bs.reduce((s, b) => s + b.w + GAP, 0);
  while (k > 1 && width(r.b.slice(k - 1)) <= width(r.b.slice(0, k - 1))) k--;   // even lines, no lone block left over
  if (k > 0) rows.splice(i, 1, { k: r.k, b: r.b.slice(0, k) }, { k: r.k, b: r.b.slice(k) });
}
for (const r of rows) {
  let x = X0;
  for (const b of r.b) { b.x = x; x = up(x + b.w + GAP); }
  r.w = x; r.h = Math.max(0, ...r.b.map(b => b.h));
  if (r.w - GAP > PW) console.log('WIDE', Math.round(r.w), r.b.map(b => b.src).join(' ;; '));
}
const gap = { H: 14, T: 2, L: 4, M: 8, P: 14, F: 14, PAGE: 0 };
let pg = 0, y = TOP;
for (let i = 0; i < rows.length;) {
  if (rows[i].k === 'PAGE') { if (y > TOP) { pg++; y = TOP; } i++; continue; }
  let j = i; while (/^[HT]$/.test(rows[j].k) && rows[j + 1]?.k !== 'PAGE' && j + 1 < rows.length) j++;   // captions stay with the next row
  const need = rows.slice(i, j + 1).reduce((s, r) => s + up(r.h + gap[r.k]), 0);
  if (y + need > PH - 14 && y > TOP) { pg++; y = TOP; }
  for (; i <= j; i++) {
    const r = rows[i], top = Math.ceil((pg * PH + y) / 10) * 10;
    for (const b of r.b) b.y = top + Math.round((r.h - b.h) / 20) * 10;              // centred on the row
    y += up(r.h + gap[r.k]);
  }
}
const size = await load();
size.forEach((s, i) => { if (s.err || s.cross) console.log(s.err ? 'ERROR' : 'CROSS', flat[i].src, s.err); else if (s.note) console.log('NOTE', flat[i].src, '::', s.note); });
const res = await page.evaluate(() => __T.sheet(EngCalc.sheet.blocks));
let n = 0, bad = 0;
flat.forEach((b, i) => {
  if (b.ref === undefined) return;
  if (b.ref === '?') { console.log('VALUE', b.src, res[i].value.value, res[i].value.unit || '', res[i].error || ''); return; }
  n++;
  const v = res[i].value, got = v.value, ref = +b.ref, [man, exp = 0] = b.ref.split('e'), dec = (man.split('.')[1] || '').length - exp;
  const ok = Math.abs(got - ref) <= Math.max(0.51 * 10 ** -dec, 1e-6);
  if (!ok) { bad++; console.log('DIFF', b.src, '| PDF', b.ref, '| now', got, v.unit || ''); }
});
console.log(`pages ${pg + 1}, blocks ${flat.length}, compared ${n}, different ${bad}`);
fs.writeFileSync(out, JSON.stringify({ app: 'EngCalc', version: 1, settings, blocks: flat.map(({ type, x, y, src }) => ({ type, x, y, src })) }, null, 1));
if (pdf) {
  await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
  await page.click('#print');
  await page.locator('dialog[open] button[value="print"], dialog[open] button.primary').first().click();
  await page.waitForFunction(() => window.__printed);
  await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
}
await browser.close();

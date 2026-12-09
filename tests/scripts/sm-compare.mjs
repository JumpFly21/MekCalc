// Import a SMath .sm through EngCalc's importer, evaluate it, and compare every block that has a
// cached SMath result against EngCalc's value (to the number of decimals SMath displayed).
// usage: node scripts/sm-compare.mjs <file.sm> [out.json]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { installSerializer } from '../helpers/serialize.js';
import { APP_URL } from '../helpers/app-url.js';
const xml = fs.readFileSync(process.argv[2], 'utf8');
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage();
await p.addInitScript(installSerializer);
await p.goto(APP_URL);
await p.waitForFunction(() => window.EngCalc && window.__T);
const rows = await p.evaluate(x => {
  const doc = new DOMParser().parseFromString(x, 'application/xml');
  // SMath cached results, in sheet order (top, then left)
  const regs = [...doc.getElementsByTagName('region')].filter(r => r.getElementsByTagName('math').length)
    .map(r => {
      const res = r.getElementsByTagName('result')[0];
      let sm = null, raw = null;
      if (res) {
        const es = [...res.children].map(e => [e.getAttribute('type'), e.textContent]);
        raw = es.map(e => e[1]).join(' ');
        if (es.length === 1 && es[0][0] === 'operand') sm = es[0][1];
        else if (es.length === 2 && es[0][0] === 'operand' && es[1][1] === '-') sm = '-' + es[0][1];
      }
      return { top: +r.getAttribute('top'), left: +r.getAttribute('left'), sm, raw };
    }).sort((a, c) => a.top - c.top || a.left - c.left);
  const o = EngCalc.SMathImport.parse(x);
  const math = o.blocks.filter(bk => bk.type === 'math');
  const rs = __T.sheet(o.blocks.map(({ type, x, y, src }) => ({ type, x, y, src })));
  const mres = o.blocks.map((bk, i) => [bk, rs[i]]).filter(([bk]) => bk.type === 'math');
  return { nReg: regs.length, nMath: math.length, rows: mres.map(([bk, r], i) => ({ src: bk.src, ec: r, sm: regs[i]?.sm ?? null, smRaw: regs[i]?.raw ?? null })) };
}, xml);
await b.close();
let ok = 0, bad = 0, skip = 0;
const report = [];
for (const r of rows.rows) {
  if (r.sm === null) { skip++; continue; }
  const smv = parseFloat(r.sm);
  const v = r.ec?.value;
  const ev = v?.type === 'unit' ? v.value : typeof v?.value === 'number' ? v.value : (typeof v?.value === 'boolean' ? +v.value : NaN);
  const dec = (r.sm.split('.')[1] || '').length;
  const tol = 0.5 * 10 ** -dec * 1.0001 + 1e-12 + Math.abs(smv) * 1e-12;
  const good = Number.isFinite(ev) && Math.abs(ev - smv) <= tol;
  good ? ok++ : bad++;
  report.push({ src: r.src, smath: r.sm, engcalc: ev, err: r.ec?.error || null, ok: good });
}
console.log(`regions ${rows.nReg}, imported math ${rows.nMath}; compared ${ok + bad}: ${ok} equal, ${bad} different, ${skip} without a SMath result`);
for (const r of report.filter(r => !r.ok)) console.log('  ✗', r.src.slice(0, 70).padEnd(70), '| SMath', r.smath, '| EngCalc', r.engcalc, r.err ? '| ' + r.err.slice(0, 90) : '');
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(report, null, 1));

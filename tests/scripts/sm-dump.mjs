// Dump an imported .sm as EngCalc blocks (type, src) with EngCalc results, one per line.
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
const out = await p.evaluate(x => {
  const o = EngCalc.SMathImport.parse(x);
  const rs = __T.sheet(o.blocks.map(({ type, x, y, src }) => ({ type, x, y, src })));
  return o.blocks.map((bk, i) => ({ type: bk.type, x: bk.x, y: bk.y, src: bk.src, r: rs[i] }));
}, xml);
await b.close();
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(out.map(({ r, ...o }) => o), null, 1));
for (const o of out) {
  const v = o.r?.value || {};
  const val = o.type === 'math' ? ` → ${v.type === 'unit' ? v.value + ' ' + v.unit : v.value ?? ''}${o.r.error ? ' ERR ' + o.r.error : ''}` : '';
  console.log(`${o.type === 'math' ? '  ' : '# '}${o.src.replace(/\n/g, ' ')}${val}`);
}

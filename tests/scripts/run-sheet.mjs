// Evaluate an EngCalc .json sheet headlessly and print each math block's result.
// usage: node scripts/run-sheet.mjs <sheet.json>
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { installSerializer } from '../helpers/serialize.js';
import { APP_URL } from '../helpers/app-url.js';
const sheet = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage();
await p.addInitScript(installSerializer);
await p.goto(APP_URL);
await p.waitForFunction(() => window.EngCalc && window.__T);
const out = await p.evaluate(bl => { const r = __T.sheet(bl); return bl.map((b, i) => ({ ...b, r: r[i] })); }, sheet.blocks);
for (const o of out) if (o.type === 'math') {
  const v = o.r.value || {};
  console.log(o.src.padEnd(62), '→', v.value ?? '', v.unit ?? '', o.r.error ? 'ERR ' + o.r.error : '');
}
await b.close();

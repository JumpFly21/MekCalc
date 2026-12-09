// Show what the EngCalc preprocessor makes of each line: node scripts/pre.mjs "line" ...
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { APP_URL } from '../helpers/app-url.js';
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage();
await p.goto(APP_URL);
await p.waitForFunction(() => window.EngCalc);
console.log(await p.evaluate(l => Object.keys(window.EngCalc.Pre).join(','), 0));
for (const l of process.argv.slice(2)) {
  const r = await p.evaluate(l => { try { return JSON.stringify(window.EngCalc.Pre.parse(l)); } catch (e) { return 'ERR ' + e.message; } }, l);
  console.log(l, '\n   ', r);
}
await b.close();

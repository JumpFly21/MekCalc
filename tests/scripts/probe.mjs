// One-off: print how the engine answers a list of lines (used to design the specs).
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { installSerializer } from '../helpers/serialize.js';

const APP = pathToFileURL(path.resolve('..', 'desktop', 'dist', 'index.html')).href;
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.addInitScript(installSerializer);
await page.goto(APP);
await page.waitForFunction(() => window.EngCalc && window.__T);
const groups = JSON.parse(process.argv[2]);
for (const g of groups) {
  const r = await page.evaluate(g => (g.sheet ? __T.sheet(g.sheet.map(src => ({ src }))) : __T.lines(g)), g);
  console.log(JSON.stringify(g.sheet || g), '\n   =>', JSON.stringify(r.map(x => x && { v: x.value, e: x.error, n: x.note, k: x.kind, w: x.waitsFor })));
}
await browser.close();

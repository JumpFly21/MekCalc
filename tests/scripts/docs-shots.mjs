// Screenshots for the Polish guide (docs/img). usage: node scripts/docs-shots.mjs
import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const docs = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs');
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: 1500, height: 900 }, locale: 'pl-PL' });
await p.addInitScript(() => localStorage.setItem('engcalc.prefs.v1', JSON.stringify({ theme: 'light', view: { v: 2, mode: 'free', zoom: 1 } })));
p.on('pageerror', e => console.log('PAGEERROR', e.message));
p.on('request', r => { if (/^http/.test(r.url())) console.log('REQUEST', r.url()); });
await p.goto(pathToFileURL(path.join(docs, 'przyklad.html')).href);
await p.waitForFunction(() => window.EngCalc && document.querySelectorAll('.blk').length > 20);
await p.waitForTimeout(1500);
const errs = await p.evaluate(() => [...document.querySelectorAll('.blk.has-err .msg')].map(e => e.textContent));
console.log('errors', errs);
await p.screenshot({ path: path.join(docs, 'img', 'widok.png') });
for (const [cls, name] of [['.find-hd', 'find.png']]) {
  const el = p.locator('.blk', { has: p.locator(cls) }).first();
  await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  await el.screenshot({ path: path.join(docs, 'img', name) });
}
await b.close();

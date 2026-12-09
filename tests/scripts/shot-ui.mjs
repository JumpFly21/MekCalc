// Screenshot the app UI (toolbar + palette) with the sample sheet: node scripts/shot-ui.mjs out.png [theme] [width]
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { APP_URL } from '../helpers/app-url.js';
const [, , out, theme = 'dark', w = '1400'] = process.argv;
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: +w, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
await p.goto(APP_URL);
await p.waitForFunction(() => window.EngCalc);
await p.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
if (!(await p.locator('#palette').isVisible())) await p.click('#palBtn');
p.once('dialog', d => d.accept());
await p.click('#sample');
await p.waitForTimeout(1200);
await p.screenshot({ path: out });
console.log('errors:', errs.length ? errs : 'none');
await b.close();

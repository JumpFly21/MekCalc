// Run the app's built-in EngCalc.selfTest() and print failures.
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { APP_URL } from '../helpers/app-url.js';
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage();
const logs = [];
p.on('console', m => logs.push(m.text()));
await p.goto(APP_URL);
await p.waitForFunction(() => window.EngCalc);
const r = await p.evaluate(() => window.EngCalc.selfTest());
console.log(JSON.stringify(r).slice(0, 300));
console.log(logs.filter(l => /FAIL|✗|fail/i.test(l)).join('\n') || 'no FAIL lines');
await b.close();

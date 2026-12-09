// Load an EngCalc .json sheet, run Tidy (rendered sizes), write it back and save page shots.
// usage: node scripts/tidy-sheet.mjs <sheet.json> <out-prefix>
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { APP_URL } from '../helpers/app-url.js';
const [, , file, prefix] = process.argv;
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: 1100, height: 1400 } });
await p.goto(APP_URL);
await p.waitForFunction(() => window.EngCalc);
await p.locator('#file').setInputFiles(file);
await p.waitForTimeout(1500);
await p.evaluate(() => { window.EngCalc.tidy(); });
await p.waitForTimeout(1500);
await p.evaluate(() => { window.EngCalc.tidy(); });
await p.waitForTimeout(1500);
const sheet = await p.evaluate(() => JSON.parse(JSON.stringify(window.EngCalc.sheet)));
const orig = JSON.parse(fs.readFileSync(file, 'utf8'));
orig.blocks = sheet.blocks.map(({ id, ...r }) => r);
fs.writeFileSync(file, JSON.stringify(orig, null, 1));
console.log('errors on sheet:', await p.locator('.blk.has-err').count(), 'blocks:', orig.blocks.length);
const h = await p.evaluate(() => document.querySelector('#canvas, .canvas, #sheet')?.scrollHeight || document.body.scrollHeight);
console.log('height', h);
await p.setViewportSize({ width: 1100, height: Math.min(h + 200, 16000) });
await p.waitForTimeout(800);
await p.screenshot({ path: prefix + '.png', fullPage: true });
await b.close();

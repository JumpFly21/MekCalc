// Load an EngCalc .json sheet through the app's Import and save a screenshot.
// usage: node scripts/shot-sheet.mjs <sheet.json> <out.png>
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { APP_URL } from '../helpers/app-url.js';
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: 1100, height: 1400 } });
await p.goto(APP_URL);
await p.waitForFunction(() => window.EngCalc);
await p.locator('#file').setInputFiles(process.argv[2]);
await p.waitForTimeout(1500);
console.log('errors on sheet:', await p.locator('.blk.has-err').count());
await p.screenshot({ path: process.argv[3], fullPage: true });
await b.close();

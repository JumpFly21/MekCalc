// Test fixtures:
//   calc  – one app page per worker, for fast engine-level tests (lines / sheet evaluation).
//   app   – a fresh app page per test (own storage), for UI and serialization tests.
// Both fail the test if the page throws an uncaught error.
import { test as base, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installSerializer } from './serialize.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const APP_URL = pathToFileURL(path.join(here, '..', '..', 'desktop', 'dist', 'index.html')).href;

/** Most UI tests measure positions at 100 %, so they start in the free view (kept once the app saved its own). */
const freeView = () => {
  if (!localStorage.getItem('engcalc.prefs.v1')) localStorage.setItem('engcalc.prefs.v1', JSON.stringify({ view: { v: 2, mode: 'free', zoom: 1, fit: false, lastFit: 'w' } }));
};

async function openApp(page, url = APP_URL) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(installSerializer);
  await page.addInitScript(freeView);
  await page.goto(url);
  await page.waitForFunction(() => window.EngCalc && window.__T && window.math && window.katex);
  return errors;
}

/** Engine-level API running inside the page. */
function calcApi(page) {
  return {
    page,
    /** Evaluate lines top→bottom in one scope; returns all results. */
    lines: src => page.evaluate(s => __T.lines(s), src),
    /** Evaluate lines and return only the last result. */
    one: async (...src) => (await page.evaluate(s => __T.lines(s), src)).at(-1),
    /** Evaluate a whole sheet (Engine.run): blocks [{src, x?, y?, type?}] or plain strings (stacked top→bottom). */
    sheet: blocks => page.evaluate(b => __T.sheet(b), blocks.map(b => (typeof b === 'string' ? { src: b } : b))),
    /** Run an arbitrary function in the page. */
    eval: (fn, arg) => page.evaluate(fn, arg),
  };
}

export const test = base.extend({
  calcPage: [async ({ browser }, use) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const errors = await openApp(page);
    await use({ page, errors });
    await ctx.close();
  }, { scope: 'worker' }],

  calc: async ({ calcPage }, use) => {
    const before = calcPage.errors.length;
    await use(calcApi(calcPage.page));
    expect(calcPage.errors.slice(before), 'uncaught page errors').toEqual([]);
  },

  app: async ({ page }, use) => {
    const errors = await openApp(page);
    await use({ page, errors, ...calcApi(page), open: url => openApp(page, url) });
    expect(errors, 'uncaught page errors').toEqual([]);
  },
});
export { expect };

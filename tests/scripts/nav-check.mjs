// Manual check of zoom / page view / navigation: node scripts/nav-check.mjs <outdir>
import { chromium } from '@playwright/test';
import { APP_URL } from '../helpers/app-url.js';
const out = process.argv[2];
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: 1366, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
await p.goto(APP_URL);
await p.waitForFunction(() => window.EngCalc);
p.once('dialog', d => d.accept()); await p.click('#sample'); await p.waitForTimeout(800);
const info = () => p.evaluate(() => ({ zoom: document.querySelector('#zoomSel').value, page: document.querySelector('#pgInfo').textContent,
  top: document.querySelector('#wrap').scrollTop, sizer: document.querySelector('#sizer').style.width }));
console.log('start', await info());
await p.selectOption('#viewMode', '2'); await p.waitForTimeout(400);
console.log('2 pages', await info()); await p.screenshot({ path: out + '/nav-2pages.png' });
await p.selectOption('#viewMode', '1'); await p.waitForTimeout(400);
console.log('1 page', await info()); await p.screenshot({ path: out + '/nav-1page.png' });
await p.keyboard.press('PageDown'); await p.waitForTimeout(700);
console.log('after PgDn', await info());
await p.keyboard.press('Control+Home'); await p.waitForTimeout(700);
// click-to-create at zoom: block must land under the pointer
const wr = await p.locator('#wrap').boundingBox();
console.log('hit:', await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.tagName + '#' + e.id + '.' + e.className; }, [wr.x + 420, wr.y + 380]), await p.evaluate(() => ({ blocks: EngCalc.sheet.blocks.length, ed: !!document.querySelector('.ed') })));
await p.mouse.click(wr.x + 420, wr.y + 380);
console.log('after click', await p.evaluate(() => ({ blocks: EngCalc.sheet.blocks.length, ed: !!document.querySelector('.ed'), act: document.activeElement.className })));
await p.waitForTimeout(200);
const nb = await p.evaluate(() => { const ed = document.querySelector('.blk .ed'); const r = ed.closest('.blk').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; });
console.log('new block at', nb, 'clicked at', [wr.x + 420, wr.y + 380]);
await p.keyboard.press('Escape');
await p.selectOption('#viewMode', 'free'); await p.waitForTimeout(200);
await p.keyboard.press('Control+0'); await p.waitForTimeout(200);
console.log('free 100', await info());
// ctrl+wheel at a point
await p.mouse.move(wr.x + 300, wr.y + 300);
await p.keyboard.down('Control'); await p.mouse.wheel(0, -300); await p.keyboard.up('Control'); await p.waitForTimeout(300);
console.log('ctrl+wheel', await info());
// middle-button pan
await p.mouse.move(wr.x + 500, wr.y + 500); await p.mouse.down({ button: 'middle' }); await p.mouse.move(wr.x + 500, wr.y + 200, { steps: 5 }); await p.mouse.up({ button: 'middle' });
console.log('after middle pan', await info(), 'blocks:', await p.evaluate(() => EngCalc.sheet.blocks.length));
// drag a block at zoom 150 %: it should follow the pointer
await p.selectOption('#zoomSel', '150'); await p.waitForTimeout(200);
await p.evaluate(() => { document.querySelector('#wrap').scrollTo(0, 0); });
const blk = p.locator('.blk.math').first(); const bb = await blk.boundingBox();
await p.mouse.move(bb.x + 8, bb.y + 8); await p.mouse.down(); await p.mouse.move(bb.x + 8 + 150, bb.y + 8 + 90, { steps: 8 }); await p.mouse.up();
const bb2 = await blk.boundingBox();
console.log('drag at 150%: moved on screen', Math.round(bb2.x - bb.x), Math.round(bb2.y - bb.y), '(expect ≈150, 90 ±15)');
await p.screenshot({ path: out + '/nav-zoom150.png' });
await p.keyboard.press('Control+z');
console.log('errors:', errs.length ? errs : 'none');
await b.close();

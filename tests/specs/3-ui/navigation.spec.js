// Moving around the sheet: zoom (buttons, Ctrl+wheel, Ctrl+0), page views (free / 1 page / 2 pages
// fitted to the window), page navigation (PgUp/PgDn, ‹ ›), panning (middle mouse, Space+drag),
// and that clicks / drags still land under the pointer when zoomed.
import { test, expect } from '../../helpers/app.js';
import { block, loadSheet } from '../../helpers/ui.js';

const zoom = page => page.evaluate(() => EngCalc.__view ? EngCalc.__view.zoom : +document.querySelector('#zoomSel').value / 100);
const scroll = page => page.locator('#wrap').evaluate(w => [w.scrollLeft, w.scrollTop]);
const TWO_PAGES = [
  { type: 'heading', x: 40, y: 20, src: 'Page one' }, { type: 'math', x: 40, y: 80, src: 'a := 2' },
  { type: 'math', x: 40, y: 1200, src: 'b := a*3 =' },                   // A4 portrait page is ~998 px tall → page 2
];

test.describe('Navigation', () => {
  test('zoom buttons step and Ctrl+0 resets; the choice is remembered', async ({ app }) => {
    const { page } = app;
    await loadSheet(page, TWO_PAGES);
    await page.click('#zoomIn');
    await expect(page.locator('#zoomSel')).toHaveValue('110');
    await page.click('#zoomOut'); await page.click('#zoomOut');
    await expect(page.locator('#zoomSel')).toHaveValue('85');
    await page.reload(); await page.waitForFunction(() => window.EngCalc);
    await expect(page.locator('#zoomSel')).toHaveValue('85');
    await page.locator('#canvas').focus();
    await page.keyboard.press('Control+0');
    await expect(page.locator('#zoomSel')).toHaveValue('100');
  });

  test('Ctrl+wheel zooms around the pointer', async ({ app }) => {
    const { page } = app;
    const [, a] = await loadSheet(page, TWO_PAGES);
    const bb = await block(page, a).boundingBox();
    await page.mouse.move(bb.x + 5, bb.y + 5);
    await page.keyboard.down('Control'); await page.mouse.wheel(0, -200); await page.keyboard.up('Control');
    expect(+(await page.locator('#zoomSel').inputValue())).toBeGreaterThan(120);
    const bb2 = await block(page, a).boundingBox();
    expect(Math.abs(bb2.x - bb.x)).toBeLessThan(6);           // the block under the pointer stays put
    expect(Math.abs(bb2.y - bb.y)).toBeLessThan(6);
  });

  test('click-to-create and dragging land under the pointer at 150 %', async ({ app }) => {
    const { page } = app;
    const [, a] = await loadSheet(page, TWO_PAGES);
    await page.selectOption('#zoomSel', '150');
    await page.locator('#wrap').evaluate(w => w.scrollTo(0, 0));
    const c = await page.locator('#canvas').boundingBox();
    await page.mouse.click(c.x + 400 * 1.5, c.y + 300 * 1.5);
    const ed = page.locator('.blk .ed');
    await expect(ed).toBeFocused();
    const id = await ed.evaluate(e => e.closest('.blk').dataset.id);
    const m = await page.evaluate(i => { const b = EngCalc.sheet.blocks.find(x => x.id === i); return [b.x, b.y]; }, id);
    expect(Math.abs(m[0] - 392)).toBeLessThanOrEqual(10);
    expect(Math.abs(m[1] - 288)).toBeLessThanOrEqual(10);
    await page.keyboard.press('Escape');
    const bb = await block(page, a).boundingBox();
    await page.mouse.move(bb.x + 6, bb.y + 6); await page.mouse.down();
    await page.mouse.move(bb.x + 6 + 150, bb.y + 6 + 75, { steps: 8 }); await page.mouse.up();
    await expect.poll(() => page.evaluate(i => { const b = EngCalc.sheet.blocks.find(x => x.id === i); return [b.x, b.y]; }, a)).toEqual([140, 130]);
  });

  test('1 page / 2 pages views fit the window and show page cards', async ({ app }) => {
    const { page } = app;
    await loadSheet(page, TWO_PAGES);
    await page.selectOption('#viewMode', '2');
    await expect(page.locator('#wrap')).toHaveClass(/pagemode/);
    const w = await page.locator('#wrap').evaluate(e => e.clientWidth);
    const sw = await page.locator('#sizer').evaluate(e => e.offsetWidth);
    expect(sw).toBeLessThanOrEqual(w);                          // two pages fit side by side, no horizontal scroll
    expect(sw).toBeGreaterThan(w - 30);
    await expect(page.locator('#pages .pg:not(.out)')).toHaveCount(6);   // 2 across × (2 used rows + 1 empty)
    const z2 = +(await page.locator('#zoomSel').inputValue());
    await page.selectOption('#viewMode', '1');
    const z1 = +(await page.locator('#zoomSel').inputValue());
    expect(z1).toBeGreaterThan(z2 * 1.8);                       // one page is fitted ~twice as large
    await page.selectOption('#viewMode', 'free');
    await expect(page.locator('#wrap')).not.toHaveClass(/pagemode/);
  });

  test('PgDn / PgUp and ‹ › jump between pages; the counter follows', async ({ app }) => {
    const { page } = app;
    await loadSheet(page, TWO_PAGES);
    await expect(page.locator('#pgInfo')).toHaveText('1 / 2');
    await page.locator('#canvas').focus();
    await page.keyboard.press('PageDown');
    await expect(page.locator('#pgInfo')).toHaveText('2 / 2');
    expect((await scroll(page))[1]).toBeGreaterThan(800);
    await page.click('#pgPrev');
    await expect(page.locator('#pgInfo')).toHaveText('1 / 2');
    await expect.poll(async () => (await scroll(page))[1]).toBe(0);
    await page.click('#pgNext');
    await expect(page.locator('#pgInfo')).toHaveText('2 / 2');
    await page.locator('#canvas').focus();
    await page.keyboard.press('Control+Home');
    await expect.poll(async () => (await scroll(page))[1]).toBe(0);
  });

  test('middle mouse and Space+drag pan without creating or moving blocks', async ({ app }) => {
    const { page } = app;
    const ids = await loadSheet(page, TWO_PAGES);
    const w = await page.locator('#wrap').boundingBox();
    await page.mouse.move(w.x + 400, w.y + 400);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(w.x + 400, w.y + 150, { steps: 5 });
    await page.mouse.up({ button: 'middle' });
    expect((await scroll(page))[1]).toBeGreaterThan(200);
    await page.locator('#canvas').focus();
    await page.keyboard.down(' ');
    await page.mouse.move(w.x + 400, w.y + 150); await page.mouse.down();
    await page.mouse.move(w.x + 400, w.y + 350, { steps: 5 }); await page.mouse.up();
    await page.keyboard.up(' ');
    expect((await scroll(page))[1]).toBeLessThan(80);
    expect(await page.evaluate(() => EngCalc.sheet.blocks.map(b => b.id))).toEqual(ids);
    await expect(page.locator('.blk .ed')).toHaveCount(0);
  });
});

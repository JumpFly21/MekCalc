// Moving around the sheet: zoom (buttons, Ctrl+wheel, Ctrl+0), page views (free / 1 page / 2 pages
// fitted to the window), page navigation (PgUp/PgDn, ‹ ›), panning (middle mouse, Space+drag),
// and that clicks / drags still land under the pointer when zoomed.
import { test, expect, APP_URL } from '../../helpers/app.js';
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
    await page.mouse.dblclick(c.x + 400 * 1.5, c.y + 300 * 1.5);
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
    await expect(page.locator('#pages .pg:not(.out)')).toHaveCount(4);   // page 2 moved next to page 1: 2 across × (1 used row + 1 empty)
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

  /** Gaps between the window edges and the page group (n pages across, in row r). */
  const gaps = (page, n, r = 0) => page.evaluate(([n, r]) => {
    const w = document.querySelector('#wrap'), v = w.getBoundingClientRect();
    const pg = [...document.querySelectorAll('#pages .pg')].map(e => e.getBoundingClientRect());
    const tops = [...new Set(pg.map(b => Math.round(b.top)))].sort((a, b) => a - b);
    const row = pg.filter(b => Math.round(b.top) === tops[r]).sort((a, b) => a.left - b.left).slice(0, n);
    return { left: row[0].left - v.left, right: v.left + w.clientWidth - row.at(-1).right,
      top: row[0].top - v.top, bottom: v.top + w.clientHeight - row[0].bottom };
  }, [n, r]);

  for (const n of [1, 2]) {
    test(`${n}-page view: fit side to side and top to bottom, pages centred`, async ({ app }) => {
      const { page } = app;
      await loadSheet(page, TWO_PAGES);
      await page.selectOption('#viewMode', String(n));
      await page.click('#fitW');
      let g = await gaps(page, n);
      expect(Math.abs(g.left - g.right)).toBeLessThanOrEqual(3);
      expect(g.left).toBeLessThan(24);
      await page.click('#fitH');
      await expect(page.locator('#fitH')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#fitW')).toHaveAttribute('aria-pressed', 'false');
      g = await gaps(page, n);
      expect(Math.abs(g.left - g.right)).toBeLessThanOrEqual(3);
      expect(Math.abs(g.top - g.bottom)).toBeLessThanOrEqual(3);
      expect(g.top).toBeGreaterThan(10);
      await page.setViewportSize({ width: 1100, height: 600 });        // refits with the window
      await expect.poll(async () => { const q = await gaps(page, n); return Math.abs(q.top - q.bottom) <= 3 && q.top > 10 && Math.abs(q.left - q.right) <= 3; }).toBe(true);
      await page.selectOption('#orient', 'landscape');                  // and with the paper
      await expect.poll(async () => { const q = await gaps(page, n); return Math.abs(q.top - q.bottom) <= 3 && q.top > 10; }).toBe(true);
    });
  }

  test('fit top to bottom: the wheel turns one page at a time', async ({ app }) => {
    const { page } = app;
    await loadSheet(page, TWO_PAGES);
    await page.selectOption('#viewMode', '1'); await page.click('#fitH');
    const w = await page.locator('#wrap').boundingBox();
    await page.mouse.move(w.x + w.width / 2, w.y + w.height / 2);
    await page.mouse.wheel(0, 120);
    await expect(page.locator('#pgInfo')).toHaveText('2 / 2');
    await expect.poll(async () => { const g = await gaps(page, 1, 1); return Math.abs(g.top - g.bottom) <= 3; }).toBe(true);
    await page.waitForTimeout(400);
    await page.mouse.wheel(0, -120);
    await expect(page.locator('#pgInfo')).toHaveText('1 / 2');
  });

  test('a page to the right is reachable in the 1-page view', async ({ app }) => {
    const { page } = app;
    await loadSheet(page, [{ type: 'math', x: 40, y: 40, src: 'a := 1' }, { type: 'math', x: 760, y: 40, src: 'b := 2' }]);
    await page.selectOption('#viewMode', '1');
    await page.click('#pgNext');
    await expect(page.locator('#pgInfo')).toHaveText('2 / 2');
    await expect(page.locator('.blk').nth(1)).toBeInViewport();
  });

  test('Enter at the end of a page continues on the next page and the view follows', async ({ app }) => {
    const { page } = app;
    const sheet = [{ type: 'math', x: 40, y: 40, src: 'a := 1' }, { type: 'math', x: 40, y: 960, src: 'b := 2' }];
    for (const [mode, cell] of [['1', [0, 1]], ['2', [1, 0]]]) {
      const [, b] = await loadSheet(page, sheet);
      await page.selectOption('#viewMode', mode); await page.click('#fitH');
      await block(page, b).click();
      await expect(page.locator('.blk .ed')).toBeFocused();
      await page.keyboard.press('Enter');
      const ed = page.locator('.blk .ed');
      await expect(ed).toHaveValue('');
      await expect(ed).toBeFocused();
      await expect(ed).toBeInViewport({ ratio: 0.99 });
      const at = await ed.evaluate(e => { const k = e.closest('.blk'); return [k.offsetLeft, k.offsetTop]; });
      expect([Math.floor(at[0] / 680.3), Math.floor(at[1] / 994)]).toEqual(cell);
      await page.keyboard.press('Escape');
    }
  });

  test('palette order: most clicked first, Greek letters lower, templates and plot / find last', async ({ app }) => {
    const ids = await app.page.locator('.pal-sec').evaluateAll(e => e.map(x => x.dataset.sec));
    expect(ids).toEqual(['arith', 'define', 'units', 'const', 'func', 'greek', 'tol', 'bool', 'matrix', 'tpl', 'plot']);
  });

  for (const [name, old] of [['first start', null], ['prefs from an older version', { theme: 'light', view: { mode: 'free', zoom: 1.5 } }]]) {
    test(`standard view is 1 page fitted top to bottom (${name})`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const page = await ctx.newPage();
      await page.goto(APP_URL); await page.waitForFunction(() => window.EngCalc);
      if (old) {
        await page.evaluate(o => localStorage.setItem('engcalc.prefs.v1', JSON.stringify(o)), old);
        await page.reload(); await page.waitForFunction(() => window.EngCalc);
      }
      await expect(page.locator('#viewMode')).toHaveValue('1');
      await expect(page.locator('#fitH')).toHaveAttribute('aria-pressed', 'true');
      const g = await gaps(page, 1);
      expect(Math.abs(g.top - g.bottom)).toBeLessThanOrEqual(3);
      expect(Math.abs(g.left - g.right)).toBeLessThanOrEqual(3);
      await page.selectOption('#viewMode', 'free');                     // a later choice is kept
      await page.reload(); await page.waitForFunction(() => window.EngCalc);
      await expect(page.locator('#viewMode')).toHaveValue('free');
      await ctx.close();
    });
  }

  /** "column,row" page cell of every block (A4 portrait). */
  const cells = page => page.evaluate(() => EngCalc.sheet.blocks.map(b => `${Math.floor(b.x / (180 * 96 / 25.4))},${Math.floor(b.y / (263 * 96 / 25.4))}`));
  const at = (x, y, src) => ({ type: 'math', x, y, src });

  test('switching 1 → 2 → 1 pages moves pages side by side and back, results unchanged', async ({ app }) => {
    const { page } = app;
    // pages 1, 2, 3 and 5 (page 4 left blank); k is redefined on page 3
    await loadSheet(page, [at(40, 40, 'k := 2'), at(40, 1000, 'a := k*10 ='), at(300, 1500, 'c := 1'), at(40, 2040, 'k := 3'), at(40, 4100, 'd := k*10 =')]);
    const val = i => page.locator('.blk').nth(i).locator('.view');
    const pos = () => page.evaluate(() => EngCalc.sheet.blocks.map(b => [b.x, b.y]));
    const p0 = await pos();
    await page.selectOption('#viewMode', '1');
    expect(await pos()).toEqual(p0);
    await page.selectOption('#viewMode', '2');
    expect(await cells(page)).toEqual(['0,0', '1,0', '1,0', '0,1', '0,2']);
    await expect(val(1)).toContainText('20'); await expect(val(4)).toContainText('30');
    await page.reload(); await page.waitForFunction(() => window.EngCalc);
    expect(await cells(page)).toEqual(['0,0', '1,0', '1,0', '0,1', '0,2']);
    await page.selectOption('#viewMode', '1');
    expect(await cells(page)).toEqual(['0,0', '0,1', '0,1', '0,2', '0,4']);
    await expect(val(1)).toContainText('20'); await expect(val(4)).toContainText('30');
    const p1 = await pos();
    p1.forEach((q, i) => { expect(Math.abs(q[0] - p0[i][0])).toBeLessThanOrEqual(10); expect(Math.abs(q[1] - p0[i][1])).toBeLessThanOrEqual(10); });
  });

  test('writing on page 2 and switching to 2 pages shows it next to page 1; undo puts it back', async ({ app }) => {
    const { page } = app;
    const [, b] = await loadSheet(page, TWO_PAGES.slice(1));
    await page.selectOption('#viewMode', '1'); await page.click('#fitH');
    await page.click('#pgNext');
    await expect(page.locator('#pgInfo')).toHaveText('2 / 2');
    await page.selectOption('#viewMode', '2');
    expect(await cells(page)).toEqual(['0,0', '1,0']);
    for (const i of [0, 1]) await expect(page.locator('.blk').nth(i)).toBeInViewport();
    await page.locator('#viewMode').blur();
    await page.keyboard.press('Control+z');
    expect(await cells(page)).toEqual(['0,0', '0,1']);
    await expect(block(page, b).locator('.view')).toContainText('6');
  });

  test('page order "down" keeps its evaluation order when pages are re-laid', async ({ app }) => {
    const { page } = app;
    await loadSheet(page, [at(40, 40, 'k := 1'), at(40, 1100, 'k := 2'), at(760, 40, 'k := 3'), at(760, 1100, 'r := k =')], { pageOrder: 'down' });
    await page.selectOption('#viewMode', '2');                           // already two wide: nothing moves
    expect(await cells(page)).toEqual(['0,0', '0,1', '1,0', '1,1']);
    await page.selectOption('#viewMode', '1');
    expect(await cells(page)).toEqual(['0,0', '0,1', '0,2', '0,3']);
    await expect(page.locator('.blk').nth(3).locator('.view')).toContainText('3');
  });
});

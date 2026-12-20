// Find values: tries lists / ranges of inputs and lists the combinations whose results fit.
import { test, expect } from '../../helpers/app.js';
import { block, loadSheet } from '../../helpers/ui.js';

const math = (y, src) => ({ type: 'math', x: 20, y, src });
const find = (y, vary, want, more = {}) => ({ type: 'find', x: 20, y, src: JSON.stringify({ vary, want, ...more }) });
const rows = blk => blk.locator('tbody tr').evaluateAll(trs => trs.map(tr => [...tr.cells].slice(0, -1).map(c => c.textContent)));

test('lists the combinations that fit, the one nearest the middle of the range first', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, 'a := 1'), math(60, 'b.1 := 1'), math(100, 'f(x) := x*b.1'), math(140, 'y := f(a) ='),
    find(200, ['a = 1..9', 'b.1 = 1; 2,5'], ['y = 4..8'])]);
  const b = block(page, ids[4]);
  await expect(b.locator('.find-hd')).toContainText('7 of 18 fit');          // a = 4…8 with 1; a = 2, 3 with 2.5
  expect((await rows(b))[0]).toEqual(['6', '1', '6']);
  expect(await b.locator('tr.no').count()).toBe(0);
});

test('units: one unit for the whole list, limits in another unit', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, "F := 4'kN"), math(60, "d := 10'mm"), math(100, 'sigma := 4*F/(pi*d^2) to MPa ='),
    find(160, ["d = 5..9 step 2; 20'mm"], ["sigma <= 0,1'GPa"])]);
  const b = block(page, ids[3]);
  const r = await rows(b);                                                    // one short list: everything is shown, in order
  expect(r.map(x => x[0])).toEqual(['5 mm', '7 mm', '9 mm', '20 mm']);
  expect(await b.locator('tr.fit').count()).toBe(2);                         // 9 mm → 62.9 MPa, 20 mm → 12.7 MPa
  expect(r.map(x => parseFloat(x[1]) <= 100)).toEqual([false, false, true, true]);
  for (const [d, s] of r) expect(parseFloat(s)).toBeCloseTo(4 * 4000 / (Math.PI * parseFloat(d) ** 2), 3);
});

test('Use writes the row into the sheet; Ctrl+Z takes it back', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, 'z.1 := 20'), math(60, 'z.2 := 41'), math(100, 'u := z.2/z.1 ='),
    find(160, ['z.1 = 20..24', 'z.2 = round(max(2.2, 1)*z.1)'], ['u = 2,15..2,25'])]);
  const b = block(page, ids[3]);
  const src = () => page.evaluate(() => EngCalc.sheet.blocks.map(x => x.src).slice(0, 2));
  const first = (await rows(b))[0];
  await b.locator('.find-use').first().click();
  await expect(page.locator('#toast')).toContainText('Ctrl+Z to undo');
  expect(await src()).toEqual([`z.1 := ${first[0]}`, 'z.2 := round(max(2.2, 1)*z.1) =']);
  await expect(b.locator('tr.now')).toHaveCount(1);
  await expect(b.locator('.find-ed')).toHaveCount(0);                         // the click didn't open the editor
  await page.keyboard.press('Control+z');
  expect(await src()).toEqual(['z.1 := 20', 'z.2 := 41']);
});

test('nothing fits: shows the closest one; a long search finishes in the background', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, 'a := 1'), math(60, 'b := 1'), math(100, 'y := a + b ='),
    find(160, ['a = 1..5', 'b = 1..5'], ['y = 20..30']), find(400, ['a = 1..200', 'b = 1..100'], ['y >= 300'])]);
  await expect(block(page, ids[3]).locator('.find-hd')).toContainText('0 of 25 fit · closest');
  expect(await rows(block(page, ids[3]))).toEqual([['5', '5', '10']]);
  await expect(block(page, ids[4]).locator('.find-hd')).toHaveText('🔎 1 of 20,000 fit', { timeout: 20000 });
});

test('clear messages for mistakes', async ({ app }) => {
  const { page } = app;
  const base = [math(20, "L := 2'm"), math(60, 'k := 3'), math(100, 'y := 2*L ='), math(140, 'q := 5')];
  for (const [vary, want, msg] of [
    [['nope = 1..3'], ['y'], 'nope is not defined above'],
    [["L = 1..3'm"], ['y = 1..3'], 'give the limit a unit'],
    [["L = 1..3'm"], ["y = 1..3'kg"], 'different kind of unit'],
    [["L = 1..3'm"], ['y = 4'], 'give a range'],
    [['k = 1..4000', "L = 1..4000'm"], ['y'], 'too many'],
    [['k'], ['y'], 'write name = values'],
  ]) {
    const ids = await loadSheet(page, [...base, find(200, vary, want)]);
    await expect(block(page, ids[4]).locator('.msg')).toContainText(msg);
  }
  const ids = await loadSheet(page, [...base, find(200, ['k = 1..3'], ['y'])]);
  await expect(block(page, ids[4])).toContainText('k has no effect');
});

test('form: insert from the palette below a result, type, Done, and it stays after saving', async ({ app }) => {
  const { page } = app;
  await loadSheet(page, [math(20, 'a := 1'), math(60, 'y := a^2 =')]);
  await page.locator('#insMode [data-mode="find"]').click();
  await page.locator('#canvas').dblclick({ position: { x: 60, y: 200 } });
  await page.locator('.fe-vary').fill('a = 1..5');
  await page.locator('.fe-want').fill('y = 8..17');
  await expect(page.locator('.find-hd')).toContainText('2 of 5 fit');         // live preview
  await page.locator('.find-ed .pe-ok').click();
  await expect(page.locator('.find-ed')).toHaveCount(0);
  await expect(page.locator('.find-hd')).toContainText('2 of 5 fit');
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.locator('.find-hd')).toContainText('2 of 5 fit');
});

for (const width of [1280, 1366, 1400, 1440, 1536]) {
  test(`a long status message does not move the sheet (${width} px)`, async ({ app }) => {
    const { page } = app;
    await page.setViewportSize({ width, height: 900 });
    const top = () => page.evaluate(() => document.querySelector('#wrap').getBoundingClientRect().top);
    const before = await top();
    await loadSheet(page, [math(20, 'z.1 := 20'), math(60, 'y := z.1 ='), find(120, ['z.1 = 20..22'], ['y >= 21'])]);
    await page.locator('.find-use').last().click();
    await expect(page.locator('#toast')).toBeVisible();
    expect(await top()).toBe(before);
    if (width >= 1366) expect(before).toBeLessThan(100);                      // the toolbar's first part is one row
  });
}

test('printing waits for a search that is still running', async ({ app }) => {
  const { page } = app;
  await loadSheet(page, [math(20, 'a := 1'), math(60, 'b := 1'), math(100, 'y := a + b ='), find(160, ['a = 1..200', 'b = 1..200'], ['y >= 400'])]);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  expect(await page.locator('#printView .find-hd').textContent()).toContain('1 of 40,000 fit');
});

test('names that are also units (S, N) and units in an expression are drawn properly', async ({ app }) => {
  const { page } = app;
  await loadSheet(page, [math(20, "N := 4'kN"), math(60, 'S := N/2 ='), find(120, ["N = 1..3'kN"], ["S >= 1'kN", "S/(2'kN)"])]);
  const heads = page.locator('.find th [data-tex]');
  expect(await heads.locator('.katex-error').count()).toBe(0);
  for (const t of await heads.allTextContents()) expect(t).not.toContain('html');
  await expect(heads.nth(0)).toContainText('N');
  expect(await heads.nth(1).locator('.mathnormal').first().textContent()).toBe('S');
});

const GEAR = [math(20, "σ.Hlim := 400'MPa"), math(60, "σ.Flim := 200'MPa"), math(100, 'HB := 180'), math(140, 'z := 20'),
  math(180, "S := σ.Hlim*z/(10000'MPa)*(1,2 - (HB - 130)/1700) =")];

test('values that belong together change together (material)', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [...GEAR, { type: 'text', x: 400, y: 20, src: 'Steel E335, 180 HB' },
    find(240, ['material: σ.Hlim; σ.Flim; HB', 'E335: 400; 200; 180', "C45: 0,59'GPa; 200; 185", '42CrMo4: 670; 290; 280'], ['S >= 1'])]);
  const b = block(page, ids[6]);
  const r = await rows(b);
  expect(r[1][1]).toBe('590 MPa');                                           // typed in GPa, shown like the rest of the column
  expect(r.map(x => x[0])).toEqual(['E335', 'C45', '42CrMo4']);              // 3 choices, not 3 × 3 × 3
  expect(r[2].slice(1, 4)).toEqual(['670 MPa', '290 MPa', '280']);
  for (const [k, hl, hb] of [[0, 400, 180], [1, 590, 185], [2, 670, 280]])
    expect(parseFloat(r[k][4])).toBeCloseTo(hl * 20 / 10000 * (1.2 - (hb - 130) / 1700), 3);
  await expect(b.locator('tr.now .find-nm')).toHaveText('E335');
  await b.locator('.find-use').last().click();
  expect(await page.evaluate(() => EngCalc.sheet.blocks.slice(0, 3).map(x => x.src))).toEqual(["σ.Hlim := 670'MPa", "σ.Flim := 290'MPa", 'HB := 280']);
  await expect(page.locator('#toast')).toContainText('a text on the sheet still says E335');
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => EngCalc.sheet.blocks[0].src)).toBe("σ.Hlim := 400'MPa");
});

test('a set combines with other values, and mistakes in it are explained', async ({ app }) => {
  const { page } = app;
  const go = async vary => block(page, (await loadSheet(page, [...GEAR, find(240, vary, ['S >= 1'])]))[5]);
  await expect((await go(['m: σ.Hlim; HB', 'A: 400; 180', 'B: 670; 280', 'z = 10..19'])).locator('.find-hd')).toContainText('of 20 fit');
  await expect((await go(['m: σ.Hlim; HB', 'A: 400'])).locator('.msg')).toContainText('needs 2 values');
  await expect((await go(['A: 400; 180'])).locator('.msg')).toContainText('first name the values');
  await expect((await go(['m: σ.Hlim; HB'])).locator('.msg')).toContainText('add a line for each choice');
});

test('a result further down the sheet can be used; only then do changes there matter', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, 'z := 20'), math(60, 'a := 2*z ='), find(120, ['z = 10..12'], ['a', 'low >= 34']), math(500, 'k := 3'), math(540, 'low := k*z =')]);
  expect(await rows(block(page, ids[2]))).toEqual([['10', '20', '30'], ['11', '22', '33'], ['12', '24', '36']]);
  await block(page, ids[2]).locator('.find-use').last().click();
  expect(await page.evaluate(() => EngCalc.sheet.blocks[0].src)).toBe('z := 12');
});

test('“Gear steels” adds the list for the names the sheet uses', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [...GEAR, find(240, ['z = 20'], ['S >= 1'])]);
  await block(page, ids[5]).locator('.find-hd').click();
  await page.locator('.fe-mat').click();
  await expect(page.locator('.fe-vary')).toHaveValue(/material: σ\.Hlim'MPa; σ\.Flim'MPa; HB\nS275JR: 290; 170; 125\n/);
  await expect(page.locator('.find-hd')).toContainText('of 23 fit');
});

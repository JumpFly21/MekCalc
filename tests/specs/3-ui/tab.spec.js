// Tab stays on the current page: right along the row, then down, never onto the page beside or below.
import { test, expect } from '../../helpers/app.js';
import { block, loadSheet, openEditor } from '../../helpers/ui.js';

const geom = page => page.evaluate(() => ({ pw: 180 * 96 / 25.4, ph: 263 * 96 / 25.4 }));   // A4 portrait content
const boxes = page => page.evaluate(() => EngCalc.sheet.blocks.map(b => {
  const el = document.querySelector(`.blk[data-id="${b.id}"]`);
  return { id: b.id, src: b.src, x: b.x, y: b.y, r: b.x + el.offsetWidth, b: b.y + el.offsetHeight };
}));
const focusedId = page => page.evaluate(() => document.activeElement?.closest?.('.blk')?.dataset.id ?? null);

for (const view of ['1', '2']) {
  test(`typing with Tab fills the page row by row (${view}-page view)`, async ({ app }) => {
    const { page } = app;
    const [first] = await loadSheet(page, [{ type: 'math', x: 20, y: 40, src: 'a := 1' }]);
    if (view === '2') await page.selectOption('#viewMode', '2');
    const { pw } = await geom(page);
    await openEditor(page, first);
    for (let i = 0; i < 9; i++) {
      const before = await focusedId(page);
      await page.keyboard.press('Tab');
      await expect.poll(async () => { const id = await focusedId(page); return id !== null && id !== before; }).toBe(true);
      await page.keyboard.insertText(`width.${i} := 12345.678'mm + ${i}'mm =`);
    }
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    const all = (await boxes(page)).filter(b => b.src);
    expect(all).toHaveLength(10);
    for (const b of all) expect(b.r, b.src).toBeLessThanOrEqual(pw + 1);     // nothing sticks out to the right
    for (const p of all) for (const q of all) {
      if (p.id < q.id) expect(p.x < q.r && q.x < p.r && p.y < q.b && q.y < p.b, `${p.src} / ${q.src}`).toBe(false);
    }
    const typed = all.slice(1);
    typed.forEach((b, i) => { if (i) expect(b.y > typed[i - 1].y || b.x > typed[i - 1].x).toBe(true); });   // reading order
  });
}

test('at the bottom of a page Tab does not jump to the next page', async ({ app }) => {
  const { page } = app;
  const { ph } = await geom(page);
  const [id] = await loadSheet(page, [{ type: 'math', x: 600, y: Math.floor(ph / 10) * 10 - 40, src: 'a := 1' }]);
  await openEditor(page, id);
  await page.keyboard.press('Tab');
  await expect.poll(() => focusedId(page)).toBe(id);
  expect(await boxes(page)).toHaveLength(1);
});

test('a full row goes to the row below when there is one', async ({ app }) => {
  const { page } = app;
  const [, end, below] = await loadSheet(page, [
    { type: 'math', x: 20, y: 40, src: 'a := 1' }, { type: 'math', x: 600, y: 40, src: 'b := 2' },
    { type: 'math', x: 20, y: 80, src: 'c := 3' }, { type: 'math', x: 700, y: 40, src: 'd := 4' },   // d: the page on the right
  ]);
  await openEditor(page, end);
  await page.keyboard.press('Tab');
  await expect.poll(() => focusedId(page)).toBe(below);
  expect(await boxes(page)).toHaveLength(4);
});

test('tabbing through a sheet does not move blocks that were not changed', async ({ app }) => {
  const { page } = app;
  const [a] = await loadSheet(page, [
    { type: 'math', x: 20, y: 40, src: 'a := 1' }, { type: 'math', x: 560, y: 40, src: "wide.name := 123456'mm + 1'mm =" },
  ]);
  const before = await boxes(page);
  await openEditor(page, a);
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Escape');
  expect((await boxes(page)).filter(b => b.src).map(b => [b.x, b.y])).toEqual(before.map(b => [b.x, b.y]));
});

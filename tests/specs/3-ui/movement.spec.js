// Moving blocks: drag snaps live to the grid / neighbours (no jump on drop), Alt drags freely,
// dragging near the edge scrolls the sheet, arrow keys nudge the highlight, undo restores.
import { test, expect } from '../../helpers/app.js';
import { block, loadSheet } from '../../helpers/ui.js';

const pos = loc => loc.evaluate(e => [e.offsetLeft, e.offsetTop]);
const model = (page, id) => page.evaluate(i => { const b = EngCalc.sheet.blocks.find(x => x.id === i); return [b.x, b.y]; }, id);

async function dragBy(page, loc, dx, dy, { hold, alt } = {}) {
  await page.waitForFunction(() => document.getAnimations().length === 0);   // pushed blocks finish sliding first
  const bb = await loc.boundingBox();
  await page.mouse.move(bb.x + 6, bb.y + 6);
  if (alt) await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.move(bb.x + 6 + dx / 3, bb.y + 6 + dy / 3, { steps: 4 });
  await page.mouse.move(bb.x + 6 + dx, bb.y + 6 + dy, { steps: 8 });
  const mid = await pos(loc);
  if (hold) await page.waitForTimeout(hold);
  await page.mouse.up();
  if (alt) await page.keyboard.up('Alt');
  return mid;
}

test.describe('Moving blocks', () => {
  test('drag snaps to the grid while moving and does not jump on drop', async ({ app }) => {
    const { page } = app;
    const [a] = await loadSheet(page, [{ type: 'math', x: 40, y: 40, src: 'a := 1' }, { type: 'math', x: 600, y: 600, src: 'b := 2' }]);
    const mid = await dragBy(page, block(page, a), 133, 87);
    expect(mid.every(v => v % 10 === 0)).toBe(true);
    await expect.poll(() => model(page, a)).toEqual(mid);
    expect(await pos(block(page, a))).toEqual(mid);
  });

  test('drag lines up with a neighbour\'s left edge', async ({ app }) => {
    const { page } = app;
    const [a] = await loadSheet(page, [{ type: 'math', x: 40, y: 40, src: 'a := 1' }, { type: 'math', x: 300, y: 300, src: 'b := 2' }]);
    await dragBy(page, block(page, a), 300 - 40 - 6, 200);     // lands ~6 px left of b's column
    await expect.poll(() => model(page, a).then(p => p[0])).toBe(300);
  });

  test('a block dropped onto another pushes it down; evaluation order follows the drag', async ({ app }) => {
    const { page } = app;
    const [k2, k3, show] = await loadSheet(page, [
      { type: 'math', x: 40, y: 40, src: 'k := 2' }, { type: 'math', x: 40, y: 100, src: 'k := 3' }, { type: 'math', x: 40, y: 300, src: 'k =' },
    ]);
    await expect(block(page, show).locator('.view')).toContainText('3');
    await dragBy(page, block(page, k2), 0, 60);                  // drop k := 2 onto k := 3
    const [p2, p3, ps] = [await model(page, k2), await model(page, k3), await model(page, show)];
    expect(p3[1]).toBeGreaterThan(p2[1]);                        // k := 3 was pushed below the dropped block
    expect(ps[1]).toBeGreaterThan(p3[1]);
    await expect(block(page, show).locator('.view')).toContainText('3');
    // now drag k := 3 above k := 2: the last definition above "k =" is k := 2
    await dragBy(page, block(page, k3), 0, -(p3[1] - 0));
    await expect(block(page, show).locator('.view')).toContainText('2');
  });

  test('dragging near the bottom edge scrolls the sheet', async ({ app }) => {
    const { page } = app;
    const [a] = await loadSheet(page, [{ type: 'math', x: 40, y: 40, src: 'a := 1' }]);
    const wrap = await page.locator('#wrap').boundingBox();
    const bb = await block(page, a).boundingBox();
    await dragBy(page, block(page, a), 0, wrap.y + wrap.height - 8 - bb.y - 6, { hold: 600 });
    expect(await page.locator('#wrap').evaluate(w => w.scrollTop)).toBeGreaterThan(100);
    expect((await model(page, a))[1]).toBeGreaterThan(wrap.height);
  });

  test('arrow keys nudge highlighted blocks; one undo per burst', async ({ app }) => {
    const { page } = app;
    const [a, b] = await loadSheet(page, [{ type: 'math', x: 100, y: 100, src: 'a := 1' }, { type: 'math', x: 300, y: 100, src: 'b := 2' }]);
    await page.keyboard.press('Control+a');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Alt+ArrowLeft');
    expect(await model(page, a)).toEqual([119, 150]);
    expect(await model(page, b)).toEqual([319, 150]);
    await page.waitForTimeout(400);
    await page.keyboard.press('Control+z');
    await expect.poll(() => model(page, a)).toEqual([100, 100]);
    expect(await model(page, b)).toEqual([300, 100]);
  });

  test('nudge stops at the sheet edge', async ({ app }) => {
    const { page } = app;
    const [a] = await loadSheet(page, [{ type: 'math', x: 20, y: 10, src: 'a := 1' }]);
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowUp');
    expect(await model(page, a)).toEqual([0, 0]);
  });
});

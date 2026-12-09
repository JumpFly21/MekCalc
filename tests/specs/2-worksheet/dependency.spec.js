// Worksheet execution order and dependencies (Engine.run on positioned blocks):
// page order → top-to-bottom → left-to-right, redefinition/shadowing, forward references,
// and live recomputation in the real UI after an edit.
import { test, expect } from '../../helpers/app.js';
import { expectNumber } from '../../helpers/assertions.js';
import { editBlock, loadSheet, resultText } from '../../helpers/ui.js';

test.describe('Worksheet: evaluation order', () => {
  test('top-to-bottom: y := x*2 sees x defined above', async ({ calc }) => {
    const r = await calc.sheet(['x := 5', 'y := x * 2', 'y =']);
    expectNumber(r[2], 10);
  });

  test('order comes from position, not from creation order', async ({ calc }) => {
    // created bottom-first, but placed top-first on the sheet
    const r = await calc.sheet([
      { src: 'y =', x: 40, y: 200 },
      { src: 'y := x * 2', x: 40, y: 120 },
      { src: 'x := 5', x: 40, y: 40 },
    ]);
    expectNumber(r[0], 10);
  });

  test('same row: left-to-right', async ({ calc }) => {
    const r = await calc.sheet([
      { src: 'a := 1', x: 40, y: 40 },
      { src: 'a := a + 10', x: 300, y: 40 },
      { src: 'a =', x: 40, y: 100 },
    ]);
    expectNumber(r[2], 11);
  });

  test('moving a block below its dependant changes the result (as dragging does)', async ({ calc }) => {
    const before = await calc.sheet([{ src: 'k := 2', y: 40 }, { src: 'k := 3', y: 100 }, { src: 'k =', y: 160 }]);
    expectNumber(before[2], 3);
    // swap the two definitions vertically: now k := 2 is the last one above k =
    const after = await calc.sheet([{ src: 'k := 2', y: 130 }, { src: 'k := 3', y: 40 }, { src: 'k =', y: 160 }]);
    expectNumber(after[2], 2);
  });

  test('page order: a block on page 1 (right column) runs before page 2', async ({ calc }) => {
    // A4 portrait page height ≈ 994 px: y = 1100 is on page 2
    const r = await calc.sheet([
      { src: 'p := 1', x: 40, y: 40 },
      { src: 'p := p + 1', x: 400, y: 900 },
      { src: 'p =', x: 40, y: 1100 },
    ]);
    expectNumber(r[2], 2);
  });
});

test.describe('Worksheet: redefinition and shadowing', () => {
  test('regions above use the old value, regions below the new one', async ({ calc }) => {
    const r = await calc.sheet(['x := 5', 'y := x * 2', 'x := 10', 'z := x * 2', 'y =', 'z =']);
    expectNumber(r[4], 10);   // y was computed with x = 5
    expectNumber(r[5], 20);   // z sees x = 10
  });
  test('self-referencing update x := x + 1 uses the previous value', async ({ calc }) => {
    expectNumber((await calc.sheet(['x := 3', 'x := x + 1', 'x := x * 10', 'x =']))[3], 40);
  });
  test('a function uses the value of a global at the time it is called', async ({ calc }) => {
    const r = await calc.sheet(['k := 2', 'f(t) := k * t', 'a := f(5)', 'k := 3', 'b := f(5)', 'a =', 'b =']);
    expectNumber(r[5], 10);
    expectNumber(r[6], 15);
  });
  test('redefining a variable with a different unit is allowed downstream', async ({ calc }) => {
    const r = await calc.sheet(["L := 2'm", "A := L^2 to m^2", "L := 3's", 'A =', 'L =']);
    expectNumber({ ...r[3], value: { type: 'number', value: r[3].value.si } }, 4);
    expect(r[4].value.unit).toBe('s');
  });
});

test.describe('Worksheet: forward references (SMath deferred definitions)', () => {
  test('a definition that waits for a name defined further down is evaluated once it exists', async ({ calc }) => {
    const r = await calc.sheet(['u := w + 1', 'w := 4', 'u =']);
    expect(r[0].note).toMatch(/Waits for w/);
    expectNumber(r[2], 5);
  });
  test('a name that never appears turns into a clear error', async ({ calc }) => {
    const r = await calc.sheet(['u := nowhere + 1']);
    expect(r[0].error).toMatch(/not defined anywhere on the sheet/);
  });
});

test.describe('Worksheet: live recomputation in the UI', () => {
  test('editing x := 5 → x := 10 updates y = automatically', async ({ app }) => {
    const ids = await loadSheet(app.page, [
      { type: 'math', x: 40, y: 40, src: 'x := 5' },
      { type: 'math', x: 40, y: 100, src: 'y := x * 2' },
      { type: 'math', x: 40, y: 160, src: 'y =' },
    ]);
    await expect.poll(() => resultText(app.page, ids[2])).toBe('10');
    await editBlock(app.page, ids[0], 'x := 10');
    await expect.poll(() => resultText(app.page, ids[2])).toBe('20');
    // the dependent definition re-evaluated too (no stale cache)
    const r = await app.sheet(await app.eval(() => EngCalc.sheet.blocks));
    expectNumber(r.at(-1), 20);
  });

  test('an error upstream marks the dependant, fixing it clears both', async ({ app }) => {
    const ids = await loadSheet(app.page, [
      { type: 'math', x: 40, y: 40, src: "a := 1'm + 1's" },
      { type: 'math', x: 40, y: 100, src: 'b := a * 2 =' },
    ]);
    await expect(app.page.locator(`[data-id="${ids[0]}"]`)).toHaveClass(/has-err/);
    await expect(app.page.locator(`[data-id="${ids[1]}"]`)).toHaveClass(/has-err/);
    await editBlock(app.page, ids[0], "a := 1'm + 1'cm");
    await expect(app.page.locator(`[data-id="${ids[0]}"]`)).not.toHaveClass(/has-err/);
    await expect(app.page.locator(`[data-id="${ids[1]}"]`)).not.toHaveClass(/has-err/);
  });
});

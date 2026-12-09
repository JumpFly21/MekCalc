// Circular definitions must fail gracefully: quickly, with an error on every member, never hang.
import { test, expect } from '../../helpers/app.js';
import { expectNumber } from '../../helpers/assertions.js';
import { loadSheet } from '../../helpers/ui.js';

const CYCLES = {
  'two-cycle': ['p1 := p2 + 1', 'p2 := p1 + 1'],
  'three-cycle': ['q1 := q3 * 2', 'q2 := q1 + 1', 'q3 := q2 - 1'],
  'self-reference': ['r1 := r1 + 1'],
  'cycle through a function': ['f(x) := x + c2', 'c1 := f(1)', 'c2 := c1 * 2'],
};

test.describe('Cycle detection', () => {
  for (const [name, lines] of Object.entries(CYCLES)) {
    test(`${name}: every member errors and evaluation terminates`, async ({ calc }) => {
      const t0 = Date.now();
      const r = await calc.sheet(lines);
      expect(Date.now() - t0, 'took too long: possible infinite loop').toBeLessThan(2000);
      for (const [i, res] of r.entries()) {
        if (res.kind === 'func') continue;
        expect(res.error, `line ${i + 1} "${lines[i]}" should be an error`).toBeTruthy();
        expect(res.value.type).toBe('undefined');
      }
    });
  }

  test('unrelated blocks after a cycle still evaluate', async ({ calc }) => {
    const r = await calc.sheet(['p1 := p2 + 1', 'p2 := p1 + 1', 'ok := 6 * 7', 'ok =']);
    expectNumber(r[3], 42);
  });

  test('the error names the cycle instead of "not defined anywhere"', async ({ calc }) => {
    test.fail(true, 'Gap: a cycle is reported as "Undefined variable p2: it is not defined anywhere on the sheet", although p2 is defined');
    const r = await calc.sheet(['p1 := p2 + 1', 'p2 := p1 + 1']);
    expect(r[0].error).toMatch(/circular|cycle/i);
  });

  test('UI stays responsive with a cycle on the sheet', async ({ app }) => {
    await loadSheet(app.page, [
      { type: 'math', x: 40, y: 40, src: 'p1 := p2 + 1' },
      { type: 'math', x: 40, y: 100, src: 'p2 := p1 + 1' },
      { type: 'math', x: 40, y: 160, src: 'z := 1 =' },
    ]);
    await expect(app.page.locator('.blk.has-err')).toHaveCount(2);
    expect(await app.eval(() => 1 + 1)).toBe(2);   // page not stuck
  });
});

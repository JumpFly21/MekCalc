// Editing formulas. EngCalc's editor is a linear text input (not a 2-D structured editor like
// SMath's), so "structured" edits are simulated with the caret: insert / delete inside nested
// fractions, exponents and parentheses, then check the source, the parsed AST and the value.
import { test, expect } from '../../helpers/app.js';
import { expectClose, expectNumber, rng } from '../../helpers/assertions.js';
import { block, commitEdit, loadSheet, openEditor, sheetResults } from '../../helpers/ui.js';

/** Put the caret at character index i of the editor input. */
async function caretAt(ed, i) {
  await ed.press('Home');
  for (let k = 0; k < i; k++) await ed.press('ArrowRight');
}

/** Parse like the engine does and return the canonical AST text, or the parse error. */
const astOf = (page, src) => page.evaluate(s => {
  try { return math.parse(EngCalc.Pre.parse(s).expr).toString({ parenthesis: 'auto' }); }
  catch (e) { return 'ERROR: ' + e.message; }
}, src);

const SETUP = [
  { type: 'math', x: 40, y: 40, src: 'a := 1' }, { type: 'math', x: 200, y: 40, src: 'b := 2' },
  { type: 'math', x: 360, y: 40, src: 'c := 7' }, { type: 'math', x: 520, y: 40, src: 'd := 3' },
];

/** Load SETUP + one formula block; returns the formula's id. */
async function withFormula(page, src) {
  const ids = await loadSheet(page, [...SETUP, { type: 'math', x: 40, y: 120, src }]);
  return ids.at(-1);
}
async function commit(page, ed) {
  const id = await ed.evaluate(el => el.closest('.blk').dataset.id);
  await commitEdit(page, ed, id);
}
const lastResult = async page => (await sheetResults(page)).at(-1);
const srcOf = (page, id) => page.evaluate(i => EngCalc.sheet.blocks.find(b => b.id === i).src, id);

test.describe('Editor: edits inside nested structures', () => {
  test('insert into the denominator of a fraction: (a+b)/(c-d) → (a+b)/(c-d*2)', async ({ app }) => {
    const src = '(a + b)/(c - d) =';
    const id = await withFormula(app.page, src);
    expectNumber(await lastResult(app.page), 0.75);
    const ed = await openEditor(app.page, id);
    await caretAt(ed, src.indexOf('d)') + 1);
    await ed.pressSequentially('*2');
    // live preview recomputes before committing
    await expect(block(app.page, id).locator('.live')).toContainText('3');
    await commit(app.page, ed);
    expect(await srcOf(app.page, id)).toBe('(a + b)/(c - d*2) =');
    expect(await astOf(app.page, '(a + b)/(c - d*2)')).toBe('(a + b) / (c - d * 2)');
    expectNumber(await lastResult(app.page), 3);
  });

  test('delete inside an exponent: 2^(3+1) → 2^(3)', async ({ app }) => {
    const src = '2^(3+1) =';
    const id = await withFormula(app.page, src);
    const ed = await openEditor(app.page, id);
    await caretAt(ed, src.indexOf(')'));
    await ed.press('Backspace');
    await ed.press('Backspace');
    await commit(app.page, ed);
    expect(await srcOf(app.page, id)).toBe('2^(3) =');
    expectNumber(await lastResult(app.page), 8);
  });

  test('wrap a sub-expression in new parentheses changes precedence, not the rest of the AST', async ({ app }) => {
    const src = 'a + b * c =';
    const id = await withFormula(app.page, src);
    expectNumber(await lastResult(app.page), 15);
    const ed = await openEditor(app.page, id);
    await caretAt(ed, 0);
    await ed.press('(');
    await caretAt(ed, 'a + b'.length + 1);
    await ed.press(')');
    await commit(app.page, ed);
    expect(await srcOf(app.page, id)).toBe('(a + b) * c =');
    expectNumber(await lastResult(app.page), 21);
  });

  test('delete a whole parenthesised group from a nested expression', async ({ app }) => {
    const src = '((a + b)*(c + d))^2 =';
    const id = await withFormula(app.page, src);
    expectNumber(await lastResult(app.page), 900);
    const ed = await openEditor(app.page, id);
    const from = src.indexOf('*(c + d)');
    await caretAt(ed, from + '*(c + d)'.length);
    for (let k = 0; k < '*(c + d)'.length; k++) await ed.press('Backspace');
    await commit(app.page, ed);
    expect(await srcOf(app.page, id)).toBe('((a + b))^2 =');
    expectNumber(await lastResult(app.page), 9);
  });

  test('an unbalanced intermediate state shows an error live but commits cleanly once fixed', async ({ app }) => {
    const id = await withFormula(app.page, 'a + b =');
    const ed = await openEditor(app.page, id);
    await caretAt(ed, 0);
    await ed.press('(');                                         // "(a + b =" is unbalanced
    await expect(block(app.page, id).locator('.live .lv-err')).toBeVisible();
    await caretAt(ed, '(a + b'.length);
    await ed.press(')');
    await expect(block(app.page, id).locator('.live .lv-err')).toHaveCount(0);
    await commit(app.page, ed);
    expectNumber(await lastResult(app.page), 3);
  });
});

test.describe('Editor: keyboard conventions', () => {
  test('typing ":" inserts ":=" (and a following "=" is swallowed)', async ({ app }) => {
    const id = await withFormula(app.page, 'z');
    const ed = await openEditor(app.page, id);
    await ed.press('End');
    await ed.pressSequentially(':=5');
    await commit(app.page, ed);
    expect(await srcOf(app.page, id)).toBe('z:=5');
  });
  test('numpad decimal key always types "." (Polish keyboards type ",")', async ({ app }) => {
    const id = await withFormula(app.page, 'x := 1');
    const ed = await openEditor(app.page, id);
    await ed.press('End');
    await ed.press('NumpadDecimal');
    await ed.pressSequentially('5');
    await commit(app.page, ed);
    expect(await srcOf(app.page, id)).toBe('x := 1.5');
  });
  test('Escape cancels the edit', async ({ app }) => {
    const id = await withFormula(app.page, 'x := 1');
    const ed = await openEditor(app.page, id);
    await ed.fill('x := 999');
    await ed.press('Escape');
    expect(await srcOf(app.page, id)).toBe('x := 1');
  });
  test('Ctrl+Z undoes a committed edit', async ({ app }) => {
    const id = await withFormula(app.page, 'x := 1');
    const ed = await openEditor(app.page, id);
    await ed.fill('x := 2');
    await commit(app.page, ed);
    expect(await srcOf(app.page, id)).toBe('x := 2');
    await app.page.locator('#canvas').focus();
    await app.page.keyboard.press('Control+z');
    await expect.poll(() => app.page.evaluate(() => EngCalc.sheet.blocks.at(-1).src)).toBe('x := 1');
  });
  test('pasting text with decimal commas normalises them', async ({ app }) => {
    const id = await withFormula(app.page, 'x := ');
    const ed = await openEditor(app.page, id);
    await ed.press('End');
    await ed.evaluate(el => {
      const dt = new DataTransfer();
      dt.setData('text', '2,5 + min(1, 3)');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await commit(app.page, ed);
    expect(await srcOf(app.page, id)).toBe('x := 2.5 + min(1, 3)');
  });
  test('emptying a block and committing deletes it', async ({ app }) => {
    const id = await withFormula(app.page, 'x := 1');
    const ed = await openEditor(app.page, id);
    await ed.fill('');
    await ed.press('Enter');
    await app.page.keyboard.press('Escape');
    await expect(block(app.page, id)).toHaveCount(0);
  });
});

test.describe('Editor: AST integrity', () => {
  const CORPUS = [
    '(a + b)/(c - d)', '2^(3+1)', '((a+b)*(c+d))^2', '-a^2', '(-a)^2', 'a/b/c', 'a/(b/c)', '2^3^2',
    'sqrt(a^2 + b^2)', 'sin(a)^2 + cos(a)^2', 'f(x) := x^2 + 1', "F := 15'kN", 'M.b / W.b to MPa',
    'x < 0 ? -x : x', '[1, 2; 3, 4] * [5; 6]', 'sum(k^2, k, 1, 10)', "odch(50'mm, +0.1, -0.2)",
  ];
  test('parse → print → parse is stable and evaluates identically', async ({ calc }) => {
    const out = await calc.eval(list => list.map(src => {
      const st = EngCalc.Pre.parse(src);
      const n1 = math.parse(st.expr);
      const t1 = n1.toString({ parenthesis: 'keep' });
      const n2 = math.parse(t1);
      const t2 = n2.toString({ parenthesis: 'keep' });
      const scope = () => new Map([['a', 1.5], ['b', 2], ['c', 7], ['d', 3], ['x', -2], ['k', 1],
        ['M_b', math.unit('4 kN m')], ['W_b', math.unit('21206 mm^3')]]);
      let v1, v2;
      try { v1 = math.format(n1.evaluate(scope()), 14); } catch (e) { v1 = 'E'; }
      try { v2 = math.format(n2.evaluate(scope()), 14); } catch (e) { v2 = 'E'; }
      return { src, stable: t1 === t2, same: v1 === v2, t1, t2, v1, v2 };
    }), CORPUS);
    for (const o of out) {
      expect(o.stable, `${o.src}: ${o.t1} ≠ ${o.t2}`).toBe(true);
      expect(o.same, `${o.src}: ${o.v1} ≠ ${o.v2}`).toBe(true);
    }
  });

  test('random single-character deletions never crash the engine (300 variants)', async ({ calc }) => {
    const r = rng(42);
    const variants = Array.from({ length: 300 }, () => {
      const s = CORPUS[Math.floor(r() * CORPUS.length)];
      const i = Math.floor(r() * s.length);
      return s.slice(0, i) + s.slice(i + 1);
    });
    const out = await calc.eval(list => list.map(src => {
      try {
        const res = __T.lines(['a := 1', 'b := 2', 'c := 7', 'd := 3', src]).at(-1);
        return res && ('error' in res) ? 'ok' : 'no-result';
      } catch (e) { return 'THROWN ' + e.message; }
    }), variants);
    expect(out.map((o, i) => [variants[i], o]).filter(([, o]) => o !== 'ok')).toEqual([]);
  });

  test('editing in the UI never leaves the sheet with a stale value', async ({ app }) => {
    const id = await withFormula(app.page, 'a + b =');
    for (const [text, expected] of [['a * b =', 2], ['a - b =', -1], ['(a + b)^2 =', 9], ['b / a =', 2]]) {
      const ed = await openEditor(app.page, id);
      await ed.fill(text);
      await commit(app.page, ed);
      expectClose((await lastResult(app.page)).value.value, expected);
    }
  });
});

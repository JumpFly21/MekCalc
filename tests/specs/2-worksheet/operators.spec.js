// The three "equals": definition (:=), evaluation (=), boolean equality (==).
import { test, expect } from '../../helpers/app.js';
import { ERR, expectBoolean, expectEngineError, expectNumber, expectQuantity } from '../../helpers/assertions.js';

test.describe('Operator := (definition)', () => {
  test('defines a variable without showing a result', async ({ calc }) => {
    const [r] = await calc.lines(['x := 5']);
    expect(r.kind).toBe('assign');
    expect(r.name).toBe('x');
    expect(r.show).toBe(false);
    expectNumber(r, 5);
  });
  test('":= … =" defines and shows', async ({ calc }) => {
    const [r] = await calc.lines(['x := 2 + 3 =']);
    expect(r.kind).toBe('assign');
    expect(r.show).toBe(true);
    expectNumber(r, 5);
  });
  test('dotted names become subscripts and stay distinct', async ({ calc }) => {
    const res = await calc.lines(['t.1 := 2', 't.2 := 3', 't.1 * t.2 =']);
    expect(res[0].name).toBe('t_1');
    expectNumber(res[2], 6);
  });
  test('function definition f(x) := …', async ({ calc }) => {
    const [r] = await calc.lines(['f(x) := x^2']);
    expect(r.kind).toBe('func');
    expect(r.value.type).toBe('function');
  });
  test('definition with a display unit: := … to unit', async ({ calc }) => {
    expectQuantity(await calc.one("d := 0,06'm to mm", 'd ='), 60, 'mm');
  });
  test('SMath-style "x = 5" at the start of a line also defines', async ({ calc }) => {
    const res = await calc.lines(['x = 5', 'x * 2 =']);
    expect(res[0].kind).toBe('assign');
    expectNumber(res[1], 10);
  });
  test('chain K = formula = value assigns the value', async ({ calc }) => {
    expectNumber(await calc.one('K.1 := 1.1', 'K.2 := 1.2', 'K = K.1*K.2 = 1.32', 'K ='), 1.32);
  });
});

test.describe('Operator = (evaluation)', () => {
  test('evaluates an expression and shows it', async ({ calc }) => {
    const [r] = await calc.lines(['2 + 2 =']);
    expect(r.kind).toBe('expr');
    expectNumber(r, 4);
  });
  test('evaluating does not change the scope', async ({ calc }) => {
    const res = await calc.lines(['x := 1', 'x + 100 =', 'x =']);
    expectNumber(res[2], 1);
  });
  test("= 'unit on an expression converts only the displayed value", async ({ calc }) => {
    const res = await calc.lines(["F := 2'kN", "F*1 = 'N", 'F to N =', 'F =']);
    expectQuantity(res[1], 2000, 'N');
    expectQuantity(res[2], 2000, 'N');
    expectQuantity(res[3], 2, 'kN');
  });
  test("\"F = 'N\" shows F in newtons and does not redefine F", async ({ calc }) => {
    test.fail(true, "Bug: a bare name before = 'unit is taken as the SMath-style definition F = 1 N, silently overwriting F");
    const res = await calc.lines(["F := 2'kN", "F = 'N", 'F =']);
    expectQuantity(res[1], 2000, 'N');
    expectQuantity(res[2], 2, 'kN');
  });
  test('evaluating an undefined name is an error', async ({ calc }) => {
    expectEngineError(await calc.one('nope ='), ERR.UNDEFINED_VAR);
  });
});

test.describe('Operator == (boolean equality)', () => {
  const CASES = [
    ['2 == 2', true], ['2 == 3', false], ['0.1 + 0.2 == 0.3', true],   // mathjs compares with epsilon
    ["5'm == 500'cm", true], ["1'kN == 1000'N", true], ['[1, 2] == [1, 2]', null],
    ['2 != 3', true], ['3 > 2', true], ['2 >= 3', false],
  ];
  for (const [src, expected] of CASES) {
    if (expected === null) continue;
    test(`${src} → ${expected}`, async ({ calc }) => {
      expectBoolean(await calc.one(`${src} =`), expected);
    });
  }
  test('== does not assign', async ({ calc }) => {
    const res = await calc.lines(['a := 2', 'a == 3', 'a =']);
    expectBoolean(res[1], false);
    expectNumber(res[2], 2);
  });
  test('== between incompatible dimensions is an error', async ({ calc }) => {
    expectEngineError(await calc.one("5'm == 5's ="), ERR.UNIT_MISMATCH);
  });
  test('element-wise == on vectors returns a boolean vector', async ({ calc }) => {
    const r = await calc.one('[1, 2] == [1, 3] =');
    expect(r.value.type).toBe('matrix');
    expect(r.value.value.map(v => v.value)).toEqual([true, false]);
  });
});

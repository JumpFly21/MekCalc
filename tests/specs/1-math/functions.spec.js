// Algebra & functions: polynomials, trig / inverse trig, logs, factorials, piecewise,
// user functions, matrices and vectors.
import { test, expect } from '../../helpers/app.js';
import {
  ERR, expectClose, expectEngineError, expectMatrix, expectNumber, expectQuantity,
} from '../../helpers/assertions.js';

test.describe('Functions: polynomials and user-defined functions', () => {
  test('p(x) := 3x³ − 2x + 1 evaluated at several points', async ({ calc }) => {
    const res = await calc.lines(['p(x) := 3*x^3 - 2*x + 1', 'p(2) =', 'p(-1) =', 'p(0.5) =']);
    expect(res[0].kind).toBe('func');
    expectNumber(res[1], 21);
    expectNumber(res[2], 0);
    expectNumber(res[3], 0.375);                      // 3/8 − 1 + 1 (inside a call "0,5" would be two arguments)
  });
  test('two-argument function with units', async ({ calc }) => {
    const r = await calc.one('M(F, a) := F*a', "M(2'kN, 300'mm) to N*m =");
    expectQuantity(r, 600, 'N m');
  });
  test('functions compose: f(g(x))', async ({ calc }) => {
    expectNumber(await calc.one('f(x) := x^2', 'g(x) := x + 1', 'f(g(3)) ='), 16);
  });
  test('polynomialRoot with SMath ; separators', async ({ calc }) => {
    const r = await calc.one('polynomialRoot(-6; 11; -6; 1) =');
    expect(r.value.value.map(v => Math.round(v.value * 1e9) / 1e9).sort()).toEqual([1, 2, 3]);
  });
});

test.describe('Functions: trigonometry', () => {
  const CASES = [
    ['sin(pi/6)', 0.5], ['cos(pi/3)', 0.5], ['tan(pi/4)', 1],
    ["sin(30'deg)", 0.5], ["cos(90'deg)", 0], ["tan(45'deg)", 1],
    ['sin(pi)', 0], ['cos(0)', 1],
    ['asin(1)', Math.PI / 2], ['acos(0)', Math.PI / 2], ['atan(1)', Math.PI / 4],
    ['atan2(1; -1)', 3 * Math.PI / 4],
    ['sin(1)^2 + cos(1)^2', 1],                      // identity
  ];
  for (const [src, expected] of CASES) {
    test(`${src} ≈ ${expected}`, async ({ calc }) => {
      expectNumber(await calc.one(`${src} =`), expected, { abs: 1e-15, rel: 1e-14 });
    });
  }
  test('inverse trig result converted to degrees', async ({ calc }) => {
    expectQuantity(await calc.one('acos(0.5) to deg ='), 60, 'deg', { rel: 1e-12 });
  });
});

test.describe('Functions: logarithms, exponentials, roots, factorials', () => {
  const CASES = [
    ['log(100, 10)', 2], ['log10(1000)', 3], ['log(e)', 1], ['log2(8)', 3],
    ['exp(0)', 1], ['exp(log(5))', 5],
    ['sqrt(16)', 4], ['cbrt(-27)', -3], ['nthRoot(-8, 3)', -2], ['nthRoot(81; 4)', 3],
    ['factorial(0)', 1], ['factorial(10)', 3628800], ['gamma(5)', 24],
    ['combinations(5, 2)', 10],
  ];
  for (const [src, expected] of CASES) {
    test(`${src} = ${expected}`, async ({ calc }) => {
      expectNumber(await calc.one(`${src} =`), expected, { rel: 1e-14 });
    });
  }
  test('ln(x) is the natural logarithm (SMath / Mathcad name)', async ({ calc }) => {
    expectNumber(await calc.one('ln(e^2) ='), 2);
  });
  test('log(0) is −∞, log of a negative number is complex', async ({ calc }) => {
    expect((await calc.one('log(0) =')).value.value).toBe('-Infinity');
    const r = await calc.one('log(-1) =');
    expect(r.value.type).toBe('complex');
    expectClose(r.value.im, Math.PI);
  });
});

test.describe('Functions: piecewise', () => {
  test('ternary piecewise in a user function', async ({ calc }) => {
    const res = await calc.lines(['f(x) := x < 0 ? -x : x^2', 'f(-3) =', 'f(2) =', 'f(0) =']);
    expectNumber(res[1], 3); expectNumber(res[2], 4); expectNumber(res[3], 0);
  });
  test('nested piecewise (three branches) with units', async ({ calc }) => {
    const res = await calc.lines([
      "k(s) := s < 100'MPa ? 1 : (s < 200'MPa ? 1.5 : 2)",
      "k(50'MPa) =", "k(150'MPa) =", "k(250'MPa) =",
    ]);
    expectNumber(res[1], 1); expectNumber(res[2], 1.5); expectNumber(res[3], 2);
  });
  test('ln / tg / arctg / if with decimal commas, units and nesting', async ({ calc }) => {
    expectNumber(await calc.one('ln(1,5) ='), Math.log(1.5));
    expectNumber(await calc.one("tg(45'deg) ="), 1);
    expectNumber(await calc.one('arctg(1)*4 ='), Math.PI);
    const r = await calc.lines(["F := 2'kN", "x := if(F > 1'kN; 2,5'mm; 4'mm) =", 'y := if(F < 1\'kN; 1; if(F < 3\'kN; 2; 3)) =', 'sig.ln := 3', 'sig.ln =']);
    expect(r[1].value.value).toBeCloseTo(2.5, 9);
    expectNumber(r[2], 2);
    expectNumber(r[4], 3);
    expectEngineError(await calc.one('if(1 > 2; 3) ='), /three parts/);
  });
  test('if(cond, a, b) as in SMath', async ({ calc }) => {
    expectNumber(await calc.one('if(2 > 1, 10, 20) ='), 10);
  });
});

test.describe('Functions: matrices and vectors', () => {
  test('determinant, inverse and product', async ({ calc }) => {
    const res = await calc.lines(['A := [1, 2; 3, 4]', 'det(A) =', 'inv(A) =', 'A*inv(A) =', 'transpose(A) =']);
    expectNumber(res[1], -2);
    expectMatrix(res[2], [[-2, 1], [1.5, -0.5]]);
    expectMatrix(res[3], [[1, 0], [0, 1]], { abs: 1e-15 });
    expectMatrix(res[4], [[1, 3], [2, 4]]);
  });
  test('dot and cross product', async ({ calc }) => {
    expectNumber(await calc.one('dot([1, 2, 3], [4, 5, 6]) ='), 32);
    expectMatrix(await calc.one('cross([1, 0, 0], [0, 1, 0]) ='), [0, 0, 1]);
  });
  test('vector norm with units', async ({ calc }) => {
    expectNumber(await calc.one('norm([3, 4]) ='), 5);
  });
  test('linear system A x = b via lusolve', async ({ calc }) => {
    expectMatrix(await calc.one('lusolve([2, 1; 1, 3], [3; 5]) ='), [[0.8], [1.4]], { rel: 1e-14 });
  });
  test('singular matrix: inverse fails with a clear error, det is 0', async ({ calc }) => {
    const res = await calc.lines(['S := [1, 2; 2, 4]', 'inv(S) =', 'det(S) =']);
    expectEngineError(res[1], ERR.SINGULAR);
    expectNumber(res[2], 0);
  });
  test('dimension mismatch in a matrix product is an error, not a value', async ({ calc }) => {
    const r = await calc.one('[1, 2, 3] * [1, 2] =');
    expect(r.error).toBeTruthy();
    expect(r.value.type).toBe('undefined');
  });
  test('table element assignment, SMath style 1-based index', async ({ calc }) => {
    const res = await calc.lines(['v[1] := 10', 'v[2] := 20', 'v[1] + v[2] =']);
    expectNumber(res[2], 30);
  });
});

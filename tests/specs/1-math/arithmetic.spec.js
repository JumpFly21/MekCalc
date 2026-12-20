// Arithmetic & precedence: PEMDAS/BODMAS, parentheses, unary minus, chained exponents,
// floating-point tolerance vs exact fractions, SMath input conventions (decimal comma).
import { test, expect } from '../../helpers/app.js';
import { expectClose, expectNumber } from '../../helpers/assertions.js';

const PRECEDENCE = [
  ['2 + 3 * 4', 14],
  ['(2 + 3) * 4', 20],
  ['2 + 3 * 4^2', 50],
  ['10 - 4 - 3', 3],                 // left-associative subtraction
  ['100 / 10 / 5', 2],               // left-associative division
  ['2 * 3 / 4 * 5', 7.5],
  ['8 / 2 * (2 + 2)', 16],           // the viral one: left to right after the parenthesis
  ['2^3^2', 512],                    // right-associative: 2^(3^2)
  ['(2^3)^2', 64],
  ['-2^2', -4],                      // unary minus binds looser than ^
  ['(-2)^2', 4],
  ['2^-2', 0.25],                    // unary minus in the exponent
  ['-(-(-3))', -3],
  ['3 - -2', 5],
  ['-3 * -3', 9],
  ['2 * -3^2', -18],
  ['(1 + (2 * (3 + 4))) / 5', 3],
  ['((((((7))))))', 7],
  ['((2 + 3) * (4 - 1))^2 / (9 / 3)', 75],
  ['7 mod 3', 1],
  ['-7 mod 3', 2],                   // mathjs mod is floored (result has the sign of the divisor)
  ['5!', 120],
  ['3! ^ 2', 36],
  ['2(3 + 1)', 8],                   // implicit multiplication
  ['2 pi', 2 * Math.PI],
  ['1e3 + 1E-3', 1000.001],
];

test.describe('Arithmetic: operator precedence and associativity', () => {
  for (const [src, expected] of PRECEDENCE) {
    test(`${src} = ${expected}`, async ({ calc }) => {
      expectNumber(await calc.one(`${src} =`), expected, { rel: 1e-14 });
    });
  }
});

test.describe('Arithmetic: decimal comma (Polish keyboard) and separators', () => {
  const CASES = [
    ['55,8', 55.8],
    ['1,5 + 2,25', 3.75],
    ['min(2, 3)', 2],                // comma + space inside a call separates arguments
    ['min(2,3)', 2],                 // no space: still a separator for multi-argument functions
    ['sqrt(6,25)', 2.5],             // unary function: the comma is a decimal comma
    ['max(1,5, 2)', 2],              // spaced separator → the other comma is decimal: max(1.5, 2)
    ['max(1;5;-2)', 5],              // SMath-PL argument separator ;
  ];
  for (const [src, expected] of CASES) {
    test(`${src} → ${expected}`, async ({ calc }) => {
      expectNumber(await calc.one(`${src} =`), expected);
    });
  }

  // A bare separator (",-", ",x") means plain commas separate the arguments; "comma + space" keeps 1,5 decimal.
  test('max(1,5,-2) treats ",-" as an argument separator → 5', async ({ calc }) => {
    expectNumber(await calc.one('max(1,5,-2) ='), 5);
  });
  test('polynomialRoot(-6,11,-6,1) gives the roots 1, 2, 3', async ({ calc }) => {
    const r = await calc.one('polynomialRoot(-6,11,-6,1) =');
    expect(r.value.type).toBe('matrix');
    expect(r.value.value.map(v => Math.round(v.value)).sort()).toEqual([1, 2, 3]);
  });
  for (const [src, expected] of [['max(1,5; 0,5)', 1.5], ['max(2,x.1)', 7], ['max(1,5;-2)', 1.5]]) {
    test(`${src} → ${expected}`, async ({ calc }) => {
      expectNumber(await calc.one('x.1 := 7', `${src} =`), expected);
    });
  }
  test('a matrix with a bare separator: [1,2,-3] has three elements; [1,5, 2] has two', async ({ calc }) => {
    expect((await calc.one('[1,2,-3] =')).value.size).toEqual([3]);
    expect((await calc.one('[1,5, 2] =')).value.value.map(v => v.value)).toEqual([1.5, 2]);
  });
});

test.describe('Arithmetic: floating point vs exact values', () => {
  test('0.1 + 0.2 is not bit-exact 0.3 but is within 1 ULP', async ({ calc }) => {
    const r = await calc.one('0.1 + 0.2 =');
    expect(r.value.value).not.toBe(0.3);
    expectClose(r.value.value, 0.3, { rel: Number.EPSILON, abs: 0 });
  });
  test('1/3 * 3 rounds back to exactly 1', async ({ calc }) => {
    expect((await calc.one('1/3 * 3 =')).value.value).toBe(1);
  });
  test('large integers lose precision beyond 2^53 (documented double behaviour)', async ({ calc }) => {
    const r = await calc.one('2^53 + 1 =');
    expect(r.value.value).toBe(2 ** 53);
  });
  test('catastrophic cancellation stays within tolerance: (1 + 1e-15) - 1', async ({ calc }) => {
    expectClose((await calc.one('(1 + 1e-15) - 1 =')).value.value, 1e-15, { rel: 0.12 });
  });
  test('sum of 0.1 ten times is 1 within 2 ULP', async ({ calc }) => {
    const r = await calc.one('sum(0.1, k, 1, 10) =');
    expectClose(r.value.value, 1, { rel: 2 * Number.EPSILON, abs: 0 });
  });
});

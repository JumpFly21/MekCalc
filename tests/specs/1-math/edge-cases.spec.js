// Edge cases & fuzzing: division by zero, 0^0, negative roots (the engine is always in complex
// mode), overflow / underflow, undefined names, malformed syntax, and random input that must
// never crash, hang or throw out of the engine.
import { test, expect } from '../../helpers/app.js';
import { ERR, expectComplex, expectEngineError, expectNumber, rng } from '../../helpers/assertions.js';

test.describe('Edge cases: IEEE special values', () => {
  const CASES = [
    ['1/0', 'Infinity'], ['-1/0', '-Infinity'], ['0/0', 'NaN'],
    ['0^0', 1], ['1e308 * 10', 'Infinity'], ['2^1024', 'Infinity'], ['factorial(171)', 'Infinity'],
    ['1e-320', 1e-320],                 // subnormal survives
    ['1e-400', 0],                      // underflow to zero
    ['1e308 * 10 - 1e308 * 10', 'NaN'], // ∞ − ∞
  ];
  for (const [src, expected] of CASES) {
    test(`${src} → ${expected}`, async ({ calc }) => {
      expectNumber(await calc.one(`${src} =`), expected);
    });
  }
  test('division by a zero quantity keeps the unit and gives ∞', async ({ calc }) => {
    const r = await calc.one("10'N / 0'mm^2 =");
    expect(r.error).toBeNull();
    expect(r.value.type).toBe('unit');
    expect(r.value.si).toBe(Infinity);
  });
});

test.describe('Edge cases: negative roots and domain errors (complex mode)', () => {
  test('sqrt(-4) = 2i', async ({ calc }) => expectComplex(await calc.one('sqrt(-4) ='), 0, 2));
  test('(-8)^(1/3) is the principal complex root 1 + 1.732i', async ({ calc }) => {
    expectComplex(await calc.one('(-8)^(1/3) ='), 1, Math.sqrt(3), { rel: 1e-12 });
  });
  test('nthRoot(-8, 3) is the real root −2', async ({ calc }) => {
    expectNumber(await calc.one('nthRoot(-8, 3) ='), -2);
  });
  test('asin(2) leaves the real domain → complex', async ({ calc }) => {
    const r = await calc.one('asin(2) =');
    expect(r.value.type).toBe('complex');
  });
  test('i^2 = −1', async ({ calc }) => expectComplex(await calc.one('i^2 ='), -1, 0));
});

test.describe('Edge cases: undefined names and malformed syntax', () => {
  const CASES = [
    ['undefinedThing + 1 =', ERR.UNDEFINED_VAR],
    ['foo(2) =', ERR.UNDEFINED_FN],
    ['3 +* 4 =', ERR.SYNTAX],
    ['(2 + 3 =', ERR.SYNTAX],
    ['sin( =', ERR.SYNTAX],
    ['2 + =', ERR.SYNTAX],
    ['* 3 =', ERR.SYNTAX],
    ['[1, 2; 3] =', /.+/],               // ragged matrix
    ['x := ', ERR.MISSING_EXPR],
  ];
  for (const [src, pattern] of CASES) {
    test(`"${src}" → ${pattern}`, async ({ calc }) => {
      expectEngineError(await calc.one(src), pattern);
    });
  }
  test('a syntax error reports the character position', async ({ calc }) => {
    expect((await calc.one('3 +* 4 =')).error).toMatch(/char \d+/);
  });
  test('an expression with an undefined name and no "=" is shown as a formula (SMath), not an error', async ({ calc }) => {
    const r = await calc.one('a.b + c.d');
    expect(r.error).toBeNull();
    expect(r.note).toMatch(/Shown as a formula/);
  });
});

test.describe('Edge cases: fuzzing (random input never crashes or hangs the engine)', () => {
  const TOKENS = ['1', '2,5', '0', 'x', 'pi', '+', '-', '*', '/', '^', '(', ')', '[', ']', ';', ',', ':=',
    '=', '==', "'m", "'kN", ' to mm', 'sin(', 'sqrt(', 'odch(', '±', '!', '.', '"', ' ', 'mod', '?', ':', 'e'];

  test('500 random token strings: every line returns a value or an error', async ({ calc }) => {
    const r = rng(1234);
    const inputs = Array.from({ length: 500 }, () =>
      Array.from({ length: 1 + Math.floor(r() * 12) }, () => TOKENS[Math.floor(r() * TOKENS.length)]).join(''));
    const started = Date.now();
    const out = await calc.eval(lines => lines.map(src => {
      try {
        const res = __T.lines(['x := 3', src]).at(-1);
        return res && (res.error !== undefined) ? 'ok' : 'no-result';
      } catch (e) { return 'THROWN: ' + e.message; }
    }), inputs);
    const bad = out.map((o, i) => [inputs[i], o]).filter(([, o]) => o !== 'ok');
    expect(bad, 'inputs that threw out of the engine').toEqual([]);
    expect(Date.now() - started, 'fuzz batch took too long').toBeLessThan(15_000);
  });

  test('deeply nested parentheses (200 levels) evaluate', async ({ calc }) => {
    expectNumber(await calc.one('('.repeat(200) + '1 + 1' + ')'.repeat(200) + ' ='), 2);
  });
  test('long sums (300 terms) evaluate', async ({ calc }) => {
    expectNumber(await calc.one(Array(300).fill('1').join(' + ') + ' ='), 300);
  });
  test('a 5000-term sum exceeds the parser recursion depth and is reported as an error, not a crash', async ({ calc }) => {
    const r = await calc.one(Array(5000).fill('1').join(' + ') + ' =');
    expect(r.error).toMatch(/call stack/i);
  });
});

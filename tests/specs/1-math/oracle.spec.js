// Oracle comparison: app results vs references computed independently in Python
// (SymPy at 40 digits, fractions.Fraction exact, decimal.Decimal). See oracle/oracle.py.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from '../../helpers/app.js';
import { expectClose, expectMatrix, expectNumber, expectQuantity } from '../../helpers/assertions.js';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures', 'oracle.json');
// Documented looser tolerances (reason in the comment):
const LOOSE = {
  '(1 + 1/1000)^1000': 1e-12,  // x^1000 amplifies the rounding of 1.001 by ~1000×
  '1 psi to kPa': 1e-10,       // mathjs: psi = 6894.75729276459 Pa (exact: 6894.757293168361)
  '1 hp to W': 1e-10,          // mathjs: hp = 745.6998715386 W (exact: 745.6998715822702)
};
const O = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;

test.describe('Oracle (SymPy / fractions / decimal)', () => {
  test.skip(!O, 'fixtures/oracle.json is missing: run "npm run oracle" (needs Python + SymPy)');
  if (!O) return;

  test.describe('functions vs SymPy (40-digit reference)', () => {
    for (const c of O.functions) {
      test(`${c.expr} ≈ ${c.value}`, async ({ calc }) => {
        // a few ULP: libm-level accuracy, not exact
        expectNumber(await calc.one(`${c.expr} =`), c.value, { rel: LOOSE[c.expr] ?? 1e-13, abs: 1e-300 });
      });
    }
  });

  test.describe('exact rationals vs fractions.Fraction', () => {
    for (const c of O.exact) {
      test(`${c.expr} = ${c.exact}`, async ({ calc }) => {
        // each operand is rounded once, so a cancelling difference may lose a few ULP of the larger operand
        expectNumber(await calc.one(`${c.expr} =`), c.value, { rel: 4 * Number.EPSILON, abs: 1e-15 });
      });
    }
  });

  test.describe('decimal literals vs decimal.Decimal', () => {
    for (const c of O.decimal) {
      test(`${c.expr} ≈ ${c.decimal}`, async ({ calc }) => {
        expectNumber(await calc.one(`${c.expr} =`), c.value, { rel: 4 * Number.EPSILON, abs: 1e-16 });
      });
    }
  });

  test.describe('unit conversions vs exact SI definitions', () => {
    for (const c of O.units) {
      test(`${c.expr} = ${c.value}`, async ({ calc }) => {
        const r = await calc.one(c.expr.replace(/^(\S+) (\S+)/, "$1'$2") + ' =');
        // mathjs defines a few customary units (psi, hp) to ~11 significant digits only
        expectQuantity(r, c.value, c.unit.replace('/', ' / '), { rel: LOOSE[c.expr] ?? 1e-12 });
      });
    }
  });

  test.describe('matrices vs SymPy exact', () => {
    for (const [i, c] of O.matrices.entries()) {
      test(`matrix #${i + 1} ${c.matrix}: det, inv, solve`, async ({ calc }) => {
        const res = await calc.lines([`M := ${c.matrix}`, 'det(M) =', 'inv(M) =', `lusolve(M, ${c.rhs}) =`]);
        expectNumber(res[1], c.det, { rel: 1e-12, abs: 1e-12 });
        expectMatrix(res[2], c.inv, { rel: 1e-12, abs: 1e-13 });
        expectMatrix(res[3], c.solve.map(v => [v]), { rel: 1e-12, abs: 1e-13 });
      });
    }
  });

  test(`fuzz: ${O.fuzz.length} random precedence expressions vs exact Fraction`, async ({ calc }) => {
    const out = await calc.eval(list => list.map(e => __T.lines([e + ' =']).at(-1)), O.fuzz.map(f => f.expr));
    out.forEach((r, i) => {
      const f = O.fuzz[i];
      expectNumber(r, f.value, { rel: 1e-12, abs: 1e-12, label: `${f.expr} (exact ${f.exact}):` });
    });
  });
});

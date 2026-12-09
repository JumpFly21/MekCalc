// The concrete fixture (fixtures/cases.js): realistic worksheets + tricky edge cases.
import { test } from '../../helpers/app.js';
import { expectEngineError, expectNumber, expectQuantity, expectTolerance } from '../../helpers/assertions.js';
import { CASES } from '../../fixtures/cases.js';

test.describe('Fixture: realistic engineering cases and edge cases', () => {
  for (const c of CASES) {
    test(`${c.id}: ${c.title}`, async ({ calc }) => {
      const r = await calc.one(...c.lines);
      const e = c.expect;
      const opts = { rel: e.rel ?? 1e-12, abs: e.abs ?? 1e-12, label: c.id };
      if (e.error) expectEngineError(r, e.error, ...(e.also || []));
      else if (e.tol) expectTolerance(r, e.tol, e.unit, opts);
      else if (e.unit) expectQuantity(r, e.value, e.unit, opts);
      else expectNumber(r, e.value, opts);

      if (c.alt) {                                   // an equivalent formulation gives the same value
        const r2 = await calc.one(...c.alt);
        expectQuantity(r2, e.value, e.unit, { ...opts, rel: 1e-9 });
      }
    });
  }
});

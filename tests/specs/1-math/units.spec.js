// Units & dimensional analysis: conversions, compound units, mismatch errors, display units,
// tolerances (deviations) carried through calculations.
import { test, expect } from '../../helpers/app.js';
import {
  ERR, expectClose, expectEngineError, expectNumber, expectQuantity, expectTolerance,
} from '../../helpers/assertions.js';

test.describe('Units: conversions', () => {
  const CASES = [
    ['5 m + 200 cm', 7, 'm'],
    ["5'm + 200'cm to m", 7, 'm'],
    ["1500'mm to m", 1.5, 'm'],
    ["1'h to s", 3600, 's'],
    ["72'km/h to m/s", 20, 'm / s'],
    ["1'kN*m to N*m", 1000, 'N m'],
    ["210'GPa to MPa", 210000, 'MPa'],
    ["1'kWh to kJ", 3600, 'kJ'],
    ["2.5'bar to kPa", 250, 'kPa'],
    ["90'deg to rad", Math.PI / 2, 'rad'],
    ["1450'rpm to rad/s", 151.84364492350667, 'rad / s'],
    ["20'degC to K", 293.15, 'K'],
  ];
  for (const [src, expected, unit] of CASES) {
    test(`${src} = ${expected} ${unit}`, async ({ calc }) => {
      expectQuantity(await calc.one(`${src} =`), expected, unit, { rel: 1e-12 });
    });
  }
  test("= 'unit placeholder gives the result a display unit", async ({ calc }) => {
    expectQuantity(await calc.one("F := 12'kN", "F*0.5'm = 'N*m"), 6000, 'N m');
  });
  test('apostrophe and space unit syntax are equivalent', async ({ calc }) => {
    const [a, b] = [await calc.one("210'GPa ="), await calc.one('210 GPa =')];
    expectClose(a.value.si, b.value.si);
  });
});

test.describe('Units: compound units (N, Pa, J, W)', () => {
  const CASES = [
    ["10'kg * 9.81'm/s^2 to N", 98.1, 'N'],
    ["1000'N / 1'm^2 to Pa", 1000, 'Pa'],
    ["1'kN / 1'mm^2 to MPa", 1000, 'MPa'],
    ["10'N * 2'm to J", 20, 'J'],
    ["500'J / 2's to W", 250, 'W'],
    ["2'kN * 3'm/s to kW", 6, 'kW'],
    ["1'Pa * 1'm^3 to J", 1, 'J'],
  ];
  for (const [src, expected, unit] of CASES) {
    test(`${src} = ${expected} ${unit}`, async ({ calc }) => {
      expectQuantity(await calc.one(`${src} =`), expected, unit, { rel: 1e-12 });
    });
  }
  test('units cancel to a plain number', async ({ calc }) => {
    expectNumber(await calc.one("(5'm) / (2'm) ="), 2.5);
  });
  test('stress has the dimension of pressure: M L⁻¹ T⁻²', async ({ calc }) => {
    const r = await calc.one("1'MPa =");
    expect(r.value.dims.slice(0, 3)).toEqual([1, -1, -2]);
  });
});

test.describe('Units: dimensional mismatch errors', () => {
  const CASES = [
    ["5'm + 2's", /length/, /time/],
    ["1'kg - 1'N", /mass/, /force/],
    ["1'MPa + 1'kN", /pressure/, /force/],
    ["3'm + 2", /length/, /dimensionless/],
  ];
  for (const [src, a, b] of CASES) {
    test(`${src} → mismatch names both dimensions`, async ({ calc }) => {
      expectEngineError(await calc.one(`${src} =`), ERR.UNIT_MISMATCH, a, b);
    });
  }
  test('converting to an incompatible unit names both sides', async ({ calc }) => {
    expectEngineError(await calc.one("5'm to s ="), ERR.UNIT_MISMATCH, /length/, /time/);
  });
  test('comparing different dimensions is an error', async ({ calc }) => {
    expectEngineError(await calc.one("5'm == 5's ="), ERR.UNIT_MISMATCH);
  });
  test('unknown unit is reported by name', async ({ calc }) => {
    expectEngineError(await calc.one("5'foo"), ERR.UNKNOWN_UNIT, /foo/);
  });
  test('mismatch inside a deeper expression is located', async ({ calc }) => {
    const r = await calc.one("a := 2'm", "b := 3's", 'c := (a + b) * 2 =');
    expectEngineError(r, ERR.UNIT_MISMATCH, /length/, /time/);
  });
  test('an undefined variable whose name is also a unit symbol is not silently a unit', async ({ calc }) => {
    expectEngineError(await calc.one('b + 1 ='), ERR.UNDEFINED_VAR);
    for (const n of ['s', 'm', 't', 'h', 'g', 'l', 'A', 'N', 'F', 'T']) expectEngineError(await calc.one(`${n} * 2 =`), ERR.UNDEFINED_VAR);
  });
  test('the same letters still mean units after a number, an apostrophe or "to"', async ({ calc }) => {
    expectQuantity(await calc.one('z := 5 b ='), 5, 'b');
    expectQuantity(await calc.one("k := 3'b ="), 3, 'b');
    expectQuantity(await calc.one('v := 3 m/s ='), 3, 'm / s');
    expectQuantity(await calc.one('a := 9.81 m/s^2 ='), 9.81, 'm / s^2');
    expectQuantity(await calc.one('M := 5 N*m ='), 5, 'N m');
    expectQuantity(await calc.one('x := 2 h to min ='), 120, 'minute');
  });
  test('defined one-letter names and function parameters are variables', async ({ calc }) => {
    expectQuantity(await calc.one("b := 20'mm", 'y := b * 2 ='), 40, 'mm');
    expectQuantity(await calc.one("t := 2's", "v := 6'm / t ="), 3, 'm / s');
    expectNumber(await calc.one('f(t) := 2*t', 'x := f(3) ='), 6);
  });
  test('on a sheet, an undefined b says how to write the unit', async ({ calc }) => {
    const [r] = await calc.sheet(['y := b * 2 =']);
    expect(r.error).toMatch(/Undefined variable b/);
    expect(r.error).toContain("1'b");
  });
});

test.describe('Units: deviations / tolerances (worst case)', () => {
  test('± symmetric deviation', async ({ calc }) => {
    expectTolerance(await calc.one("L := 100'mm ± 0.1 ="), { nom: 100, lo: 99.9, hi: 100.1 }, 'mm');
  });
  test('product of toleranced values uses the corners', async ({ calc }) => {
    const r = await calc.one("x := odch(50'mm, +0.25, -0.1)", "D := odch(25'mm, +0.1, -0.05)", 'y := x*D to mm^2 =');
    expectTolerance(r, { nom: 1250, lo: 1245.005, hi: 1261.275 }, 'mm^2', { rel: 1e-12 });
  });
  test('ISO shorthand 50 H7 and IT tolerance', async ({ calc }) => {
    const res = await calc.lines(["D := 50'mm H7", 'IT(D) to mm =']);
    expectTolerance(res[0], { nom: 50, lo: 50, hi: 50.025 }, 'mm');
    expectQuantity(res[1], 0.025, 'mm', { rel: 1e-12 });
  });
  test('unknown ISO class is a clear error', async ({ calc }) => {
    expectEngineError(await calc.one('fit(50\'mm, "Z9") ='), /Unknown tolerance class/);
  });
});

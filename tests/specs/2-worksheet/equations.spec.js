// Equations in their own blocks, solved by "a, b := solve() =" below them.
import { test, expect } from '../../helpers/app.js';
import { expectQuantity } from '../../helpers/assertions.js';

const BASE = ["L := 2'm", "F := 10'kN", "a := 0.6'm"];
const last = r => r[r.length - 1];

test.describe('Equation blocks and solve()', () => {
  test('equations with unknowns are shown, not errors; solve() below defines the unknowns', async ({ calc }) => {
    const r = await calc.sheet([...BASE, 'R.A + R.B = F', 'R.B*L - F*a = 0', 'R.A, R.B := solve() =', 'S := R.A + R.B =']);
    expect(r[3].error).toBeFalsy();
    expect(r[3].note).toMatch(/^Equation · unknowns: R\.A, R\.B/);
    expect(r[4].error).toBeFalsy();
    expect(r[4].note).toContain('R.A, R.B := solve() =');                // all unknowns so far
    expect(r[5].error).toBeFalsy();
    expectQuantity(r[6], 10, 'kN');
    const v = r[5].values;
    expect([v[0].value, v[1].value]).toEqual([7, 3]);
  });

  test('values go by name: R.B, R.A := solve() gives the same reactions', async ({ calc }) => {
    const r = await calc.sheet([...BASE, 'R.A + R.B = F', 'R.B*L - F*a = 0', 'R.B, R.A := solve() =', 'x := R.A =', 'y := R.B =']);
    expectQuantity(r[6], 7, 'kN');
    expectQuantity(r[7], 3, 'kN');
  });

  test('a plain 0 matches any unit, also inside solve(…; …)', async ({ calc }) => {
    const r = await calc.sheet([...BASE, 'R.A, R.B := solve(R.A + R.B = F; R.B*L - F*a = 0) =', 'x := R.B =']);
    expect(r[3].error).toBeFalsy();
    expectQuantity(last(r), 3, 'kN');
  });

  test('clear messages: wrong count, no equations, an unlisted unknown', async ({ calc }) => {
    let r = await calc.sheet([...BASE, 'R.A + R.B = F', 'R.B*L - F*a = 0', 'R.A, R.B, M.A := solve() =']);
    expect(last(r).error).toBe('Found 2 equations for 3 unknowns: R.A, R.B, M.A');
    r = await calc.sheet([...BASE, 'R.A, R.B := solve() =']);
    expect(last(r).error).toMatch(/^solve\(\) found no equations above it/);
    r = await calc.sheet([...BASE, 'R.A + R.B = F', 'R.B*L - F*a + M.A = 0', 'R.A, R.B := solve() =']);
    expect(last(r).error).toMatch(/^The equations also contain M\.A/);
  });

  test('one-letter names are unknowns, not units; a known name on the left makes an equation', async ({ calc }) => {
    let r = await calc.sheet(["F := 100'N", 'F = b*2', 'b := solve() =', 'y := b to N =']);
    expect(r[1].note).toMatch(/unknowns: b\b/);
    expectQuantity(last(r), 50, 'N');
    r = await calc.sheet(["F := 98.1'N", "g.0 := 9.81'm/s^2", 'F = m*g.0', 'm := solve() =', 'y := m to kg =']);
    expectQuantity(last(r), 10, 'kg', { rel: 1e-9 });
  });

  test('a solve() uses up its equations; a heading starts a new set', async ({ calc }) => {
    let r = await calc.sheet(['x + y = 3', 'x - y = 1', 'x, y := solve() =', 'u + w = 5', 'u, w := solve() =']);
    expect(last(r).error).toBe('Found 1 equation for 2 unknowns: u, w');
    r = await calc.sheet([{ src: 'p + q = 3' }, { type: 'heading', src: 'Next' }, { src: 'p - q = 1' }, { src: 'p, q := solve() =' }]);
    expect(last(r).error).toBe('Found 1 equation for 2 unknowns: p, q');
  });

  test('usual meanings stay: assignment, = unit, comparisons, checks of known values', async ({ calc }) => {
    let r = await calc.sheet(['y = 2 + 1', 'z := y =']);
    expect(last(r).value.value).toBe(3);
    r = await calc.sheet(['x := 2', '2*x = 4 =']);
    expect(last(r).error).toBeFalsy();
    expect(last(r).value.value).toBe(4);
    r = await calc.sheet(["M := 3'kN*m", "M = 'N*m"]);
    expectQuantity(last(r), 3000, 'N m');
  });
});

// Concrete, ready-to-run fixture: realistic engineering worksheets plus tricky edge cases.
// Each case is evaluated as a small sheet (lines top→bottom, one scope); the LAST line is checked.
// Expected values were computed independently in Python (see comments).
import { ERR } from '../helpers/assertions.js';

export const CASES = [
  // ---- realistic mechanical-engineering calculations ----
  {
    id: 'bolt-tensile-stress',
    title: 'M12 bolt under 25 kN: σ = F / (π d²/4)',
    lines: ["F := 25'kN", "d := 12'mm", 'A := pi*d^2/4', 'sigma := F/A to MPa ='],
    expect: { value: 221.04853207207685, unit: 'MPa' },          // 25000/(π·0.012²/4)/1e6
  },
  {
    id: 'shaft-torque-from-power',
    title: 'Torque from 7,5 kW at 1450 rpm (decimal comma, rpm unit)',
    lines: ["P := 7,5'kW", "n := 1450'rpm", 'T := P/n to N*m ='],
    // rpm is defined as an angular speed (6 deg/s), so T = P/ω directly; P/(2π·n) would count 2π twice
    expect: { value: 49.39291337334683, unit: 'N m', rel: 1e-9 }, // 7500/(2π·1450/60)
    alt: ["P := 7,5'kW", "n := 1450'rpm", 'T := P/(n to rad/s) to N*m ='],
  },
  {
    id: 'beam-midspan-deflection',
    title: 'Simply supported round shaft: δ = F L³ / (48 E I)',
    lines: ["F := 4'kN", "L := 1.2'm", "E := 210'GPa", "d := 60'mm", 'I := pi*d^4/64',
      'delta.max := F*L^3/(48*E*I) to mm ='],
    expect: { value: 1.0778747468657464, unit: 'mm' },
  },
  {
    id: 'thermal-expansion',
    title: 'Thermal elongation ΔL = α L ΔT',
    lines: ["alpha.t := 12e-6 / 1'K", "L.0 := 2.5'm", "dT := 80'K", 'dL := alpha.t*L.0*dT to mm ='],
    expect: { value: 2.4, unit: 'mm' },
  },
  {
    id: 'kinetic-energy',
    title: 'Car 1500 kg at 100 km/h: E = m v²/2',
    lines: ["m := 1500'kg", "v := 100'km/h", 'E.k := m*v^2/2 to kJ ='],
    expect: { value: 578.7037037037037, unit: 'kJ' },
  },
  {
    id: 'cylinder-force',
    title: 'Pneumatic cylinder Ø80 at 10 bar',
    lines: ["p := 10'bar", "D := 80'mm", 'F := p*pi*D^2/4 to kN ='],
    expect: { value: 5.026548245743669, unit: 'kN' },
  },
  {
    id: 'data-rate-compound-time',
    title: "Compound quantity 1'min 14's and data units",
    lines: ["t.1 := 1'min 14's", "s.1 := 55,8'MB", 'v.1 := s.1/t.1 to MB/s ='],
    expect: { value: 0.754054054054054, unit: 'MB / s' },
  },
  {
    id: 'tolerance-stack',
    title: 'Dimension chain with deviations (worst case)',
    lines: ["L.1 := 100'mm ± 0.1", "L.2 := odch(50'mm, +0.025, -0.010)", 'L := L.1 + L.2 ='],
    expect: { tol: { nom: 150, lo: 149.89, hi: 150.125 }, unit: 'mm' },
  },
  {
    id: 'iso-fit-clearance',
    title: 'ISO 286 fit Ø50 H7/g6 → clearance 9…50 µm',
    lines: ['luz := fit(50\'mm, "H7/g6") ='],
    expect: { tol: { nom: 0, lo: 0.009, hi: 0.050 }, unit: 'mm', abs: 1e-12 },
  },
  {
    id: 'solve-block-linear',
    title: 'Solve block: two unknowns, two equations',
    lines: ['a, b := solve(a + b = 3; a - b = 1)', 'a*10 + b ='],
    expect: { value: 21, rel: 1e-9 },
  },
  {
    id: 'range-sum',
    title: 'Σ k for k = 1…100 (Gauss)',
    lines: ['sum(k, k, 1, 100) ='],
    expect: { value: 5050 },
  },
  // ---- tricky edge cases ----
  {
    id: 'precedence-trap',
    title: 'Unary minus vs power, right-associative chain: -3^2 + 2^3^2',
    lines: ['-3^2 + 2^3^2 ='],
    expect: { value: 503 },                                        // -9 + 512
  },
  {
    id: 'float-cancellation',
    title: '0.1 + 0.2 − 0.3 is ~5.55e-17, not exactly 0',
    lines: ['0.1 + 0.2 - 0.3 ='],
    expect: { value: 0, abs: 1e-15 },
  },
  {
    id: 'zero-to-zero',
    title: '0^0 follows the IEEE / mathjs convention: 1',
    lines: ['0^0 ='],
    expect: { value: 1 },
  },
  {
    id: 'singular-matrix',
    title: 'Inverse of a singular matrix → clear error',
    lines: ['S := [1, 2; 2, 4]', 'inv(S) ='],
    expect: { error: ERR.SINGULAR },
  },
  {
    id: 'dimension-mismatch',
    title: "5'm + 2's → mismatch naming both dimensions",
    lines: ["5'm + 2's ="],
    expect: { error: ERR.UNIT_MISMATCH, also: [/length/, /time/] },
  },
  {
    id: 'undefined-variable',
    title: 'Using an undefined variable',
    lines: ['zz + 1 ='],
    expect: { error: ERR.UNDEFINED_VAR, also: [/zz/] },
  },
  {
    id: 'malformed-syntax',
    title: 'Two operators in a row',
    lines: ['3 +* 4 ='],
    expect: { error: ERR.SYNTAX },
  },
  {
    id: 'unit-name-vs-variable',
    title: "A variable called s must not shadow the unit in 14's",
    lines: ['s := 3', "t := 14's", 't + 0\'s to s ='],
    expect: { value: 14, unit: 's' },
  },
  {
    id: 'empty-assignment',
    title: '"x :=" with nothing after it',
    lines: ['x := '],
    expect: { error: ERR.MISSING_EXPR },
  },
];

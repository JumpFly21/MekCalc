// Unit conversions: a wide table of "value'unit to target" cases checked against exact definitions
// (SI / NIST: 1 in = 25.4 mm, 1 lb = 0.45359237 kg, g₀ = 9.80665 m/s², 1 cal = 4.184 J, …),
// round trips, compound quantities, roots of units and conversions that must fail.
import { test, expect } from '../../helpers/app.js';
import { ERR, expectEngineError, expectNumber, expectQuantity } from '../../helpers/assertions.js';

// "N*mm" → "N mm", "kg/m^3" → "kg / m^3" (as the app displays a requested unit)
// (min is stored as "minute" and shown as min on the sheet)
const shown = t => t.replace(/\s+/g, '').replace(/\bmin\b/g, 'minute').replace(/\*/g, ' ').replace(/\//g, ' / ');
const LB = 0.45359237, G0 = 9.80665, IN = 0.0254;

const GROUPS = {
  length: [
    ["1'in to mm", 25.4],
    ["1'ft to m", 0.3048],
    ["1'yd to m", 0.9144],
    ["1'mi to km", 1.609344],
    ["1'um to mm", 0.001],
    ["1'ft + 1'in to mm", 330.2],
    ["5'm + 200'cm to mm", 7000],
  ],
  area: [
    ["1'cm^2 to mm^2", 100],
    ["1'in^2 to mm^2", 645.16],
    ["1'hectare to m^2", 10000],
    ["1'cm^4 to mm^4", 10000],
  ],
  volume: [
    ["1'L to cm^3", 1000],
    ["1'm^3 to L", 1000],
    ["1'gal to L", 3.785411784],
    ["1'mL to mm^3", 1000],
  ],
  mass: [
    ["1'lb to kg", LB],
    ["1'oz to g", 28.349523125],
    ["1'tonne to kg", 1000],
    ["7850'kg/m^3 to g/cm^3", 7.85],
  ],
  force: [
    ["1'kgf to N", G0],
    ["1'lbf to N", LB * G0],
    ["1'kip to kN", 1000 * LB * G0 / 1000, 1e-8],   // mathjs: 4448.2216 N
    ["1'kN to N", 1000],
  ],
  pressure: [
    ["1'bar to MPa", 0.1],
    ["1'atm to Pa", 101325],
    ["1'psi to kPa", LB * G0 / (IN * IN) / 1000, 1e-10],   // mathjs: 6894.75729276459 Pa
    ["1'MPa to N/mm^2", 1],
    ["1'GPa to MPa", 1000],
    ["1'kN/mm^2 to GPa", 1],
    ["760'mmHg to atm", 1, 1e-5],   // mathjs: 1 mmHg = 133.322 Pa (exact 133.322387415)
  ],
  energy: [
    ["1'kWh to MJ", 3.6],
    ["1'Wh to J", 3600],
    ["1'cal to J", 4.184],
    ["1'kcal to kJ", 4.184],
    ["1'BTU to J", 1055.05585262, 1e-9],
    ["1'N*m to J", 1],
  ],
  power: [
    ["1'hp to W", 550 * 0.3048 * LB * G0, 1e-9],
    ["7,5'kW to W", 7500],
    ["230'V*10'A to kW", 2.3],
    ["1'kWh/(2'kW) to min", 30],
  ],
  torque: [
    ["1'kN*m to N*mm", 1e6],
    ["1'lbf*ft to N*m", LB * G0 * 0.3048],
    ["2'kN*150'mm to N*m", 300],
  ],
  speed: [
    ["72'km/h to m/s", 20],
    ["1'mph to m/s", 0.44704],
    ["1'm/s to km/h", 3.6],
    ["9.81'm/s^2 * 2's to km/h", 70.632],
  ],
  angle: [
    ["180'deg to rad", Math.PI],
    ["1'deg to arcmin", 60],
    ["1'arcmin to arcsec", 60],
    ["1'grad to deg", 0.9],
    ["1'rad to deg", 180 / Math.PI],
    ["1'rev to deg", 360],
  ],
  rotation: [
    ["1500'rpm to rad/s", 50 * Math.PI],
    ["1'rad/s to rpm", 30 / Math.PI],
    ["1500'rpm*0.1'm to m/s", 5 * Math.PI],   // v = ω·r
    ["8,5'kW/(1500'rpm) to N*m", 8500 / (50 * Math.PI)],
    ["1500'rpm*36500'h/1'rev to rad/rad", 3285000000],   // number of load cycles
  ],
  time: [
    ["1'day to s", 86400],
    ["2.5'h to min", 150],
    ["1'min 14's to s", 74],
    ["1'h 30'min to min", 90],
    ["1/(50'Hz) to ms", 20],
  ],
  temperature: [
    ["0'degC to K", 273.15],
    ["100'degC to degF", 212],
    ["32'degF to degC", 0],
    ["20'degC to degF", 68],
    ["12e-6/1'K * 100'K * 1'm to mm", 1.2],   // thermal expansion α·ΔT·L
  ],
  data: [
    ["1'MB to kB", 1000],
    ["1'MiB to B", 1048576],
    ["8'bit to B", 1],
    ["55.8'MB/(74's) to kB/s", 55800 / 74],
  ],
  stiffness: [
    ["1'N/mm to N/m", 1000],
    ["1'kN/mm to N/m", 1e6],
  ],
};

for (const [group, cases] of Object.entries(GROUPS)) {
  test.describe(`Conversions: ${group}`, () => {
    for (const [src, expected, rel = 1e-12] of cases) {
      const target = src.split(' to ').at(-1);
      test(`${src} = ${expected}`, async ({ calc }) => {
        expectQuantity(await calc.one(`${src} =`), expected, shown(target), { rel });
      });
    }
  });
}

test.describe('Conversions: round trips and syntax', () => {
  const TRIPS = [["5'in", 'mm', 'in'], ["3'psi", 'kPa', 'psi'], ["1500'rpm", 'rad/s', 'rpm'], ["100'degF", 'degC', 'degF'], ["2'hp", 'kW', 'hp']];
  for (const [q, via, back] of TRIPS) {
    test(`${q} → ${via} → ${back} returns the same value`, async ({ calc }) => {
      const r = await calc.one(`x := ${q} to ${via}`, `x to ${back} =`);
      expectQuantity(r, parseFloat(q), shown(back), { rel: 1e-12 });
    });
  }
  test("'in' works like 'to'", async ({ calc }) => {
    expectQuantity(await calc.one("1'ft in mm ="), 304.8, 'mm');
  });
  test("= 'unit gives the same as to unit", async ({ calc }) => {
    const a = await calc.one("2'kN*150'mm to N*m =");
    const b = await calc.one("2'kN*150'mm = 'N*m");
    expect(b.value.value).toBeCloseTo(a.value.value, 12);
  });
  test('conversion of a variable keeps the stored value in SI', async ({ calc }) => {
    const r = await calc.one("L := 1500'mm to m", "L*2 to mm =");
    expectQuantity(r, 3000, 'mm');
  });
});

test.describe('Conversions: roots and powers of units', () => {
  const CASES = [
    ["sqrt(16'mm^2)", 4, 'mm'],
    ["cbrt(27'm^3) to m", 3, 'm'],
    ["nthRoot(8'mm^3, 3) to mm", 2, 'mm'],
    ["nthRoot(10*1000'N*mm/(75'MPa), 3) to mm", Math.cbrt(10000 / 75), 'mm'],
    ["(10*1000'N*mm/(75'MPa))^(1/3) to mm", Math.cbrt(10000 / 75), 'mm'],
    ["sqrt(2'kN/1'mm*1'mm^2) to N^0.5*mm^0.5", Math.sqrt(2000), 'N^0.5 mm^0.5'],
    ["(2'm)^3 to cm^3", 8e6, 'cm^3'],
  ];
  for (const [src, expected, unit] of CASES) {
    test(`${src} = ${expected} ${unit}`, async ({ calc }) => {
      expectQuantity(await calc.one(`${src} =`), expected, unit, { rel: 1e-12 });
    });
  }
  test('root without "to" still gives a length (whole dimension, not empirical)', async ({ calc }) => {
    const r = await calc.one("M := 1000'N*mm", "k := 75'MPa", 'd := nthRoot(10*M/k, 3) =');
    expect(r.note).toBeNull();
    expectQuantity(r, Math.cbrt(10000 / 75), 'mm', { rel: 1e-12 });
  });
  test('true empirical root (∛MPa) stays a plain number with a note', async ({ calc }) => {
    const r = await calc.one("31*nthRoot(680'MPa, 3) =");
    expectNumber(r, 31 * Math.cbrt(680), { rel: 1e-12 });
    expect(r.note).toMatch(/Empirical/);
  });
});

test.describe('Conversions that must fail', () => {
  const CASES = [
    ["1'm to kg", /length/, /mass/],
    ["1'kW to N*m", /power/, /energy|torque/],
    ["1'MPa to N", /pressure/, /force/],
    ["1'N*m to W", /energy|torque/, /power/],
  ];
  for (const [src, a, b] of CASES) {
    test(`${src} → unit mismatch naming both sides`, async ({ calc }) => {
      expectEngineError(await calc.one(`${src} =`), ERR.UNIT_MISMATCH, a, b);
    });
  }
  test('unknown unit is named', async ({ calc }) => {
    expectEngineError(await calc.one("5'furlongz to m ="), ERR.UNKNOWN_UNIT, /furlongz/);
  });
});

// Assertion helpers for engine results produced by helpers/serialize.js.
import { expect } from '@playwright/test';

/** Error categories and the message patterns the app uses for them. */
export const ERR = {
  SYNTAX: /^Syntax error/,
  UNDEFINED_VAR: /^Undefined variable/,
  UNDEFINED_FN: /Undefined function/,
  UNIT_MISMATCH: /Unit mismatch|Cannot compare units with different base/,
  UNKNOWN_UNIT: /Unknown unit/,
  SINGULAR: /determinant is zero/,
  DIMENSION: /[Dd]imension mismatch|size/,
  MISSING_EXPR: /Missing expression/,
};

const asNumber = v => (v === 'Infinity' ? Infinity : v === '-Infinity' ? -Infinity : v === 'NaN' ? NaN : v);

/**
 * |actual − expected| ≤ max(abs, rel·|expected|). Handles ±Infinity and NaN exactly.
 * Default rel = 1e-12 (≈ 4 ULP-scale for doubles), abs = 1e-12.
 */
export function expectClose(actual, expected, { rel = 1e-12, abs = 1e-12, label = '' } = {}) {
  actual = asNumber(actual); expected = asNumber(expected);
  if (Number.isNaN(expected)) return expect(Number.isNaN(actual), `${label} expected NaN, got ${actual}`).toBe(true);
  if (!Number.isFinite(expected)) return expect(actual, label).toBe(expected);
  expect(typeof actual, `${label} not a number: ${JSON.stringify(actual)}`).toBe('number');
  const tol = Math.max(abs, rel * Math.abs(expected));
  const diff = Math.abs(actual - expected);
  expect(diff <= tol, `${label} |${actual} − ${expected}| = ${diff} > tolerance ${tol}`).toBe(true);
}

/** The result evaluated without an error. */
export function expectOk(r, label = '') {
  expect(r, `${label} no result`).toBeTruthy();
  expect(r.error, `${label} unexpected error`).toBeNull();
}

/** A plain number (or dimensionless) result. */
export function expectNumber(r, expected, opts = {}) {
  expectOk(r, opts.label);
  const v = r.value;
  if (v.type === 'unit' && v.dims.every(d => d === 0)) return expectClose(v.si, expected, opts);
  expect(v.type, `${opts.label || ''} expected a number, got ${JSON.stringify(v)}`).toBe('number');
  expectClose(v.value, expected, opts);
}

/** A quantity: value in `unit` (as displayed). Pass `si` instead to compare the SI value. */
export function expectQuantity(r, expected, unit, opts = {}) {
  expectOk(r, opts.label);
  expect(r.value.type, `${opts.label || ''} expected a quantity`).toBe('unit');
  if (unit) {
    expect(r.value.unit.replace(/\s+/g, ' '), `${opts.label || ''} unit`).toBe(unit);
    expectClose(r.value.value, expected, opts);
  } else expectClose(r.value.si, expected, opts);
}

/** Interval value from ±, odch(), fit(): nominal and limits in `unit`. */
export function expectTolerance(r, { nom, lo, hi }, unit, opts = {}) {
  expectOk(r, opts.label);
  expect(r.value.type).toBe('tol');
  const part = p => (p.type === 'unit' ? (expect(p.unit).toBe(unit), p.value) : p.value);
  expectClose(part(r.value.nom), nom, opts);
  expectClose(part(r.value.lo), lo, opts);
  expectClose(part(r.value.hi), hi, opts);
}

export function expectComplex(r, re, im, opts = {}) {
  expectOk(r, opts.label);
  expect(r.value.type).toBe('complex');
  expectClose(r.value.re, re, { abs: 1e-12, ...opts });
  expectClose(r.value.im, im, { abs: 1e-12, ...opts });
}

/** Matrix/vector result equal to a nested array of numbers, element-wise within tolerance. */
export function expectMatrix(r, expected, opts = {}) {
  expectOk(r, opts.label);
  expect(r.value.type).toBe('matrix');
  const walk = (a, e, at) => {
    if (Array.isArray(e)) {
      expect(a.length, `${at} length`).toBe(e.length);
      e.forEach((x, i) => walk(a[i], x, `${at}[${i}]`));
    } else expectClose(a.value, e, { ...opts, label: at });
  };
  walk(r.value.value, expected, 'm');
}

export function expectBoolean(r, expected) {
  expectOk(r);
  expect(r.value).toEqual({ type: 'boolean', value: expected });
}

/** The line failed with an error of the given category (regex from ERR, or your own). */
export function expectEngineError(r, pattern, ...also) {
  expect(r, 'no result').toBeTruthy();
  expect(r.error, `expected an error matching ${pattern}, got value ${JSON.stringify(r.value)}`).toBeTruthy();
  expect(r.error).toMatch(pattern);
  for (const p of also) expect(r.error).toMatch(p);
  expect(r.value.type, 'a failed line must not produce a value').toBe('undefined');
}

/** Deterministic PRNG (mulberry32) for fuzz tests: same seed → same cases. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Plots against a value defined on the sheet: every formula below its definition follows x
// (S.H against b goes through σ.H), and the numbers match the Find table.
import { test, expect } from '../../helpers/app.js';
import { block, loadSheet } from '../../helpers/ui.js';

const math = (y, src) => ({ type: 'math', x: 20, y, src });
const plot = (y, o) => ({ type: 'plot', x: 20, y, src: JSON.stringify({ x: 'x', size: 'S', n: 40, ...o }) });
const find = (y, vary, want) => ({ type: 'find', x: 20, y, src: JSON.stringify({ vary, want, show: 'all', rows: 50 }) });
const series = (page, id) => page.evaluate(i => { const r = EngCalc.results.get(i); return { error: r.error, sweep: r.sweep, xs: r.xs, s: r.series.map(x => ({ unit: x.unit, ys: x.ys })) }; }, id);

// a gear-like chain: b → σ.H → S.H, with something above b and something unrelated below it
const CHAIN = [
  math(20, "T.1 := 50'N*m"), math(60, "d.1 := 60'mm"), math(100, "b := 20'mm"),
  math(140, 'F.t := 2*T.1/d.1 to N ='), math(180, "σ.H := 190*sqrt(F.t/(b*d.1)*1'mm^2/1'N)*1'MPa ="),
  math(220, "σ.Hlim := 590'MPa"), math(260, 'S.H := σ.Hlim/σ.H ='), math(300, "other := 1'm"),
];
const SH = bmm => 590 / (190 * Math.sqrt((2 * 50000 / 60) / (bmm * 60)));

test('S.H against b follows the chain of formulas (not a flat line at the current S.H)', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [...CHAIN, plot(360, { x: 'b', from: "10'mm", to: "40'mm", y: ['S.H', '1.2'] })]);
  const r = await series(page, ids[8]);
  expect(r.error).toBeFalsy();
  expect(r.sweep).toBe(true);
  expect(r.xs[0]).toBe(10); expect(r.xs.at(-1)).toBe(40);
  r.xs.forEach((x, i) => expect(r.s[0].ys[i]).toBeCloseTo(SH(x), 9));
  expect(new Set(r.s[0].ys.map(v => v.toFixed(6))).size).toBe(r.xs.length);   // it changes with b
  expect(r.s[1].ys.every(v => v === 1.2)).toBe(true);
  // the sheet itself is unchanged: b and S.H keep their values below the plot
  expect(await page.evaluate(i => EngCalc.results.get(i).value, ids[6])).toBeCloseTo(SH(20), 9);
});

test('the plot and the Find table show the same numbers', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [...CHAIN, plot(360, { x: 'b', from: "10'mm", to: "40'mm", y: ['S.H'], n: 30 }),
    find(700, ["b = 10..40'mm"], ['S.H >= 1'])]);
  const r = await series(page, ids[8]);
  await expect(block(page, ids[9]).locator('.find-hd')).toContainText('of 31');
  const table = await block(page, ids[9]).locator('tbody tr').evaluateAll(trs => trs.map(tr => [parseFloat(tr.cells[0].textContent), parseFloat(tr.cells[1].textContent)]));
  for (const [b, sh] of table) {
    const i = r.xs.findIndex(x => Math.abs(x - b) < 1e-9);
    expect(r.s[0].ys[i]).toBeCloseTo(sh, 3);                              // the table shows 4 decimals
  }
});

test('a plain x, a function of x and a chain through solve still work', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [
    math(20, "F := 4'kN"), math(60, "L := 1,2'm"), math(100, 'M.g(x) := F/2*min(x, L - x)'),
    plot(140, { y: ['M.g(x) to kN*m'], from: '0', to: 'L' }),
    math(420, "a := 1'm"), math(460, 'R.A, R.B := solve(R.A + R.B = F; R.A*a = R.B*(L - a))'), math(500, 'R.Bk := R.B to kN ='),
    plot(540, { x: 'a', y: ['R.B to kN'], from: "0,2'm", to: "1'm", n: 8 }),
  ]);
  const p1 = await series(page, ids[3]);
  expect(p1.error).toBeFalsy(); expect(p1.sweep).toBe(false);
  expect(Math.max(...p1.s[0].ys)).toBeCloseTo(1.2, 9);
  const p2 = await series(page, ids[7]);
  expect(p2.error).toBeFalsy(); expect(p2.sweep).toBe(true);
  p2.xs.forEach((a, i) => expect(p2.s[0].ys[i]).toBeCloseTo(4 * a / 1.2, 6));   // R.B = F·a/L
});

test('the plot editor preview follows the chain too', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [...CHAIN, plot(360, { x: 'b', from: "10'mm", to: "40'mm", y: ['S.H'] })]);
  await block(page, ids[8]).click();
  await expect(page.locator('.plot-ed')).toBeVisible();
  const flat = await page.evaluate(() => {
    const paths = [...document.querySelectorAll('.plot-ed ~ .view path, .blk.editing svg path')].map(p => p.getAttribute('d') || '');
    return paths.filter(d => d.length > 40).map(d => new Set(d.match(/[\d.]+(?=[ L]|$)/g)).size);
  });
  expect(flat.length).toBeGreaterThan(0);
});

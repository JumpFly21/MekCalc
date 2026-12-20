// Polish interface: chosen from the browser language, switched with the EN / PL button and kept in prefs.
// Formulas, results and the user's own text stay as written.
import { test, expect } from '../../helpers/app.js';
import { block, loadSheet } from '../../helpers/ui.js';

const math = (y, src, x = 20) => ({ type: 'math', x, y, src });

test.describe('Polish browser', () => {
  test.use({ locale: 'pl-PL' });

  test('the interface starts in Polish; formulas and the user’s text are untouched', async ({ app }) => {
    const { page } = app;
    expect(await page.evaluate(() => EngCalc.I18N.lang)).toBe('pl');
    await expect(page.locator('#langBtn')).toHaveText('PL');
    await expect(page.locator('#insMode')).toContainText('Wzór');
    await expect(page.locator('.grp[data-cap="Arkusz"]')).toHaveCount(1);
    await expect(page.locator('.pal-sec[data-sec="arith"] .pal-hd')).toContainText('Liczby i operatory');
    await expect(page.locator('#new')).toHaveAttribute('title', 'Nowy pusty arkusz');
    const ids = await loadSheet(page, [{ type: 'text', x: 20, y: 20, src: 'Undo the Sheet' }, math(80, "F := 4'kN"), math(130, 'q := F / nic ='),
      math(180, "x := 1'm + 2's")]);
    await expect(block(page, ids[0])).toContainText('Undo the Sheet');
    await expect(block(page, ids[2])).toContainText('Niezdefiniowana zmienna');
    await expect(block(page, ids[3])).toContainText('Niezgodne jednostki');
    const eq = await loadSheet(page, [math(20, "F := 10'kN"), math(70, 'R.A + R.B = F'), math(120, 'R.A, R.B, M.A := solve() =')]);
    await expect(block(page, eq[1]).locator('.info')).toHaveAttribute('title', /^Równanie · niewiadome: R\.A, R\.B/);
    await expect(block(page, eq[2])).toContainText('Znaleziono równań: 1, niewiadomych: 3');
    await page.locator('#helpBtn').click();
    await expect(page.locator('#help h2')).toContainText('składnia i skróty');
  });

  test('the sample and templates come in Polish', async ({ app }) => {
    const { page } = app;
    page.on('dialog', d => d.accept());
    await page.locator('#sample').click();
    const heads = await page.evaluate(() => EngCalc.sheet.blocks.filter(b => b.type === 'heading').map(b => b.src));
    expect(heads).toContain('1. Dane');
    await page.evaluate(() => EngCalc.insertTemplate('weld'));
    expect(await page.evaluate(() => EngCalc.sheet.blocks.some(b => b.src === 'Spoina pachwinowa ścinana'))).toBe(true);
  });

  test('the plot editor and the Find block speak Polish', async ({ app }) => {
    const { page } = app;
    await loadSheet(page, [math(20, "b := 20'mm"), math(70, 'y := b / 1\'mm ='),
      { type: 'find', x: 20, y: 120, src: JSON.stringify({ vary: ["b = 10..30'mm"], want: ['y >= 15'], show: 'auto', rows: 5 }) }]);
    await expect(page.locator('#canvas .blk.find')).toContainText(/z \d+ spełnia|sprawdzono/);
    await expect(page.locator('#canvas .blk.find button').first()).toHaveText('Użyj');
  });
});

test('the EN / PL button switches the language and keeps it', async ({ app }) => {
  const { page } = app;
  await expect(page.locator('#langBtn')).toHaveText('EN');
  await expect(page.locator('#insMode')).toContainText('Math');
  await Promise.all([page.waitForEvent('load'), page.locator('#langBtn').click()]);
  await page.waitForFunction(() => window.EngCalc);
  await expect(page.locator('#langBtn')).toHaveText('PL');
  await expect(page.locator('#insMode')).toContainText('Wzór');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('engcalc.prefs.v1')).lang)).toBe('pl');
  await Promise.all([page.waitForEvent('load'), page.locator('#langBtn').click()]);
  await page.waitForFunction(() => window.EngCalc);
  await expect(page.locator('#insMode')).toContainText('Math');
});

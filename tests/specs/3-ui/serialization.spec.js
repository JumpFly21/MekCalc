// Save / load round trips through the app's own buttons: JSON export/import, autosave reload,
// SMath .sm export/import, and the single-file HTML save. Values, layout and settings must survive.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { test, expect } from '../../helpers/app.js';
import { expectClose } from '../../helpers/assertions.js';
import { block, download, loadSheet, sheetBlocks, sheetResults } from '../../helpers/ui.js';
import { installSerializer } from '../../helpers/serialize.js';

/** A worksheet that touches every block type and most features. */
const COMPLEX = [
  { type: 'heading', x: 40, y: 30, src: 'Round-trip test sheet' },
  { type: 'text', x: 40, y: 80, src: 'Shaft check, inline math $\\sigma = M/W$ and a Polish note: zażółć gęślą jaźń.' },
  { type: 'math', x: 40, y: 150, src: "F := 4'kN" },
  { type: 'math', x: 300, y: 150, src: "L := 1,2'm" },
  { type: 'math', x: 560, y: 150, src: "d := 60'mm" },
  { type: 'math', x: 40, y: 210, src: 'M.b := F*L/4 to kN*m =' },
  { type: 'math', x: 40, y: 270, src: 'W.b := pi*d^3/32 to mm^3 =' },
  { type: 'math', x: 40, y: 330, src: "sigma.b := M.b/W.b = 'MPa" },
  { type: 'math', x: 40, y: 390, src: 'A(x) := pi*x^2/4' },
  { type: 'math', x: 360, y: 390, src: 'A.s := A(d) to mm^2 =' },
  { type: 'math', x: 40, y: 450, src: "L.1 := 100'mm ± 0.1" },
  { type: 'math', x: 360, y: 450, src: "D.h := 50'mm H7 =" },
  { type: 'math', x: 40, y: 510, src: 'a, b := solve(a + b = 3; a - b = 1) =' },
  { type: 'math', x: 40, y: 570, src: 'v[1] := 10' },
  { type: 'math', x: 300, y: 570, src: 'v[2] := v[1]*2' },
  { type: 'math', x: 40, y: 630, src: 'S := sum(k^2, k, 1, 10) =' },
  { type: 'plot', x: 40, y: 690, src: JSON.stringify({ y: ['F*x to kN*m'], x: 'x', from: '0', to: 'L', xunit: 'm', size: 'S', n: 50 }) },
];
const SETTINGS = { decimals: 3, sci: 1e4, trim: true, paper: 'A4', orient: 'portrait', pageOrder: 'down' };

async function positions(page) {
  return page.evaluate(() => EngCalc.sheet.blocks.map(b => {
    const el = document.querySelector(`.blk[data-id="${b.id}"]`);
    return [el.style.left, el.style.top];
  }));
}

test.describe('Serialization: JSON export / import', () => {
  test('complex sheet survives export → import in a new session: values, layout, settings', async ({ app, browser }) => {
    await loadSheet(app.page, COMPLEX, SETTINGS);
    const before = await sheetResults(app.page);
    expect(before.filter(r => r && r.error), 'the test sheet itself must be clean').toEqual([]);

    const file = await download(app.page, () => app.page.locator('#export').dispatchEvent('click'));
    expect(file.name).toMatch(/^engcalc-\d{8}-\d{4}\.json$/);
    const saved = JSON.parse(file.text);
    expect(saved.blocks).toEqual(COMPLEX);
    expect(saved.settings).toMatchObject(SETTINGS);

    // fresh browser context = empty storage
    const ctx = await browser.newContext();
    const page2 = await ctx.newPage();
    await page2.addInitScript(installSerializer);
    await page2.goto(app.page.url());
    await page2.waitForFunction(() => window.EngCalc && window.__T);
    await loadSheet(page2, saved.blocks, saved.settings);
    expect(await sheetBlocks(page2)).toEqual(COMPLEX);
    expect(await sheetResults(page2)).toEqual(before);
    expect(await positions(page2)).toEqual(await positions(app.page));
    expect(await page2.locator('#decimals').inputValue()).toBe('3');
    await ctx.close();
  });

  test('a corrupt file is rejected with a message and the sheet is unchanged', async ({ app }) => {
    await loadSheet(app.page, COMPLEX.slice(2, 5));
    const before = await sheetBlocks(app.page);
    const msg = new Promise(res => app.page.once('dialog', d => { res(d.message()); d.dismiss(); }));
    await app.page.locator('#file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"blocks": [oops') });
    expect(await msg).toMatch(/Import failed/);
    expect(await sheetBlocks(app.page)).toEqual(before);
  });

  test('unknown block types and junk fields are dropped on import, positions snap to the grid', async ({ app }) => {
    const json = JSON.stringify({ blocks: [
      { type: 'math', x: 43, y: 57, src: 'x := 1', extra: 'ignored' },
      { type: 'video', x: 0, y: 0, src: 'nope' },
      { type: 'math', x: 40, y: 120, src: 42 },                 // src must be a string
      { type: 'math', x: 40, y: 180, src: 'x + 1 =' },
    ] });
    await app.page.locator('#file').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(json) });
    await expect.poll(async () => (await sheetBlocks(app.page)).length).toBe(2);
    expect(await sheetBlocks(app.page)).toEqual([
      { type: 'math', x: 40, y: 60, src: 'x := 1' },
      { type: 'math', x: 40, y: 180, src: 'x + 1 =' },
    ]);
  });
});

test.describe('Serialization: autosave', () => {
  test('reloading the page restores the sheet and its results', async ({ app }) => {
    await loadSheet(app.page, COMPLEX, SETTINGS);
    const before = await sheetResults(app.page);
    await app.page.waitForTimeout(1200);              // autosave is debounced
    await app.page.reload();
    await app.page.waitForFunction(() => window.EngCalc && window.__T);
    expect(await sheetBlocks(app.page)).toEqual(COMPLEX);
    expect(await sheetResults(app.page)).toEqual(before);
  });
});

test.describe('Serialization: SMath Studio .sm round trip', () => {
  test('export → import keeps every numeric result', async ({ app }) => {
    const sheet = COMPLEX.filter(b => b.type === 'math' && !/solve|\[|±|H7/.test(b.src));
    await loadSheet(app.page, sheet);
    const named = async () => Object.fromEntries((await sheetResults(app.page))
      .filter(r => r && r.name && r.value.type !== 'function' && !r.error)
      .map(r => [r.name, r.value.type === 'unit' ? r.value.si : r.value.value]));
    const before = await named();

    const file = await download(app.page, () => app.page.locator('#exportSm').dispatchEvent('click'));
    expect(file.name).toMatch(/\.sm$/);
    expect(file.text).toMatch(/<worksheet/);

    await app.page.locator('#fileSm').setInputFiles({ name: 'rt.sm', mimeType: 'application/xml', buffer: Buffer.from(file.text) });
    await expect.poll(async () => (await sheetBlocks(app.page)).length).toBeGreaterThan(0);
    await app.page.waitForTimeout(500);
    const after = await named();
    for (const [k, v] of Object.entries(before)) {
      expect(after, `variable ${k} lost in the round trip`).toHaveProperty(k);
      expectClose(after[k], v, { rel: 1e-9, label: k });
    }
  });
});

test.describe('Serialization: single-file HTML', () => {
  test('Save HTML produces a page that opens with the sheet inside', async ({ app }, testInfo) => {
    await loadSheet(app.page, COMPLEX, SETTINGS);
    const before = await sheetResults(app.page);
    const file = await download(app.page, async () => {
      await app.page.locator('#saveHtml').dispatchEvent('click');
      await app.page.locator('#saveDlg button[value="offline"]').click();
    });
    expect(file.name).toBe('Round-trip test sheet.html');
    expect(file.text).toContain('id="engcalc-embedded"');
    expect(file.text, 'offline copy must not depend on a CDN').not.toMatch(/<script src="https:/);

    const out = testInfo.outputPath('saved.html');
    fs.writeFileSync(out, file.text);
    await app.open(pathToFileURL(out).href);
    expect(await sheetBlocks(app.page)).toEqual(COMPLEX);
    expect(await sheetResults(app.page)).toEqual(before);
  });
});

test.describe('Rendering of results', () => {
  test('decimals setting changes the display, not the stored value', async ({ app }) => {
    const [id] = await loadSheet(app.page, [{ type: 'math', x: 40, y: 40, src: 'x := 2/3 =' }], { decimals: 2 });
    await expect(block(app.page, id).locator('.res')).toHaveText(/0[.,]67/);
    await app.page.locator('#decimals').selectOption('6');
    await expect(block(app.page, id).locator('.res')).toHaveText(/0[.,]666667/);
    expectClose((await sheetResults(app.page))[0].value.value, 2 / 3);
  });
  test('an error block shows the message under the formula', async ({ app }) => {
    const [id] = await loadSheet(app.page, [{ type: 'math', x: 40, y: 40, src: "1'm + 1's =" }]);
    await expect(block(app.page, id)).toHaveClass(/has-err/);
    await expect(block(app.page, id).locator('.msg')).toContainText('Unit mismatch');
  });
});

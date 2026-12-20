// 1.6.0 tools: click marks the spot (double-click / typing makes the block), Ctrl+G Greek letters, OK / NOK checks, click a result to change its unit, name suggestions, templates and constants,
// share link, folding sections.
import { test, expect } from '../../helpers/app.js';
import { block, loadSheet, openEditor, resultText } from '../../helpers/ui.js';

const math = (y, src, x = 20) => ({ type: 'math', x, y, src });
const head = (y, src) => ({ type: 'heading', x: 20, y, src });
const srcs = page => page.evaluate(() => EngCalc.sheet.blocks.map(b => b.src));

test('OK / NOK and comparisons are coloured; other text is not', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, "s := 80'MPa"), math(70, 'a := if(s <= 90\'MPa; "OK"; "NOK") ='),
    math(120, 'b := if(s <= 50\'MPa; "OK"; "NOK") ='), math(170, "s <= 50'MPa ="), math(220, 'c := "steel" ='),
    math(270, 'd := if(s <= 90\'MPa; "OK"; "NOK")')]);
  await expect(block(page, ids[1])).toHaveClass(/chk-ok/);
  await expect(block(page, ids[2])).toHaveClass(/chk-nok/);
  await expect(block(page, ids[3])).toHaveClass(/chk-nok/);
  await expect(block(page, ids[4])).not.toHaveClass(/chk-/);
  await expect(block(page, ids[5])).not.toHaveClass(/chk-/);                 // result not shown: nothing to colour
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.chk-ok .res')).color)).toBe('rgb(31, 157, 85)');
});

test('clicking a result offers compatible units and rewrites the formula; Ctrl+Z undoes', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, "F := 4'kN"), math(70, "L := 1,2'm"), math(120, 'M := F*L/4 ='),
    math(170, "M.2 := F*L to kN*m ="), math(220, "F = 'N"), math(270, 'K := 2*3 = 6'), math(320, 'k := 3 =')]);
  await block(page, ids[2]).locator('.res').click();
  const box = page.locator('#uconv');
  await expect(box).toBeVisible();
  const units = await box.locator('.uc-it[data-u]').evaluateAll(es => es.map(e => e.dataset.u));
  expect(units).toEqual(expect.arrayContaining(['N*m', 'kN*m', 'N*mm']));
  expect(units).not.toContain('MPa');
  await box.locator('.uc-it[data-u="N*mm"]').dispatchEvent('pointerdown');
  await expect(box).toBeHidden();
  expect((await srcs(page))[2]).toBe('M := F*L/4 to N*mm =');
  expect(await resultText(page, ids[2])).toMatch(/^1\.2⋅10\s?6 N⋅mm$/);
  // an existing target is replaced, "= 'unit" keeps its form
  await block(page, ids[3]).locator('.res').click();
  await box.locator('.uc-it[data-u="N*m"]').dispatchEvent('pointerdown');
  await block(page, ids[4]).locator('.res').click();
  await box.locator('.uc-it[data-u="kN"]').dispatchEvent('pointerdown');
  expect((await srcs(page)).slice(3, 5)).toEqual(['M.2 := F*L to N*m =', "F = 'kN"]);
  await page.keyboard.press('Control+z');
  expect((await srcs(page))[4]).toBe("F = 'N");
  // a given value or a plain number is not a unit result: clicking it edits the block
  expect(await block(page, ids[5]).locator('.res.conv').count()).toBe(0);
  expect(await block(page, ids[6]).locator('.res.conv').count()).toBe(0);
  // "Edit the formula" opens the editor
  await block(page, ids[2]).locator('.res').click();
  await box.locator('.uc-edit').dispatchEvent('pointerdown');
  await expect(block(page, ids[2]).locator('.ed')).toBeFocused();
});

test('names defined above are suggested while typing a formula, Tab inserts', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, "sigma.red := 80'MPa"), math(70, "sigma.b := 50'MPa"), math(120, 'A(d) := d^2'),
    math(170, 'x := 1'), math(220, 'y := 2'), math(270, 'later := 5')]);
  const ed = await openEditor(page, ids[4]);
  await ed.fill('');
  await ed.pressSequentially('y := sig');
  const box = page.locator('#uhelp');
  await expect(box).toBeVisible();
  await expect(box.locator('.uh-hd')).toContainText('Defined above');
  expect(await box.locator('.uh-it b').allTextContents()).toEqual(['sigma.red', 'sigma.b']);
  await expect(box.locator('.uh-it').first()).toContainText('80 MPa');
  await ed.press('ArrowDown'); await ed.press('ArrowDown'); await ed.press('Tab');
  await expect(ed).toHaveValue('y := sigma.b');
  await ed.pressSequentially(' + l');
  await expect(box).toBeHidden();                                           // "later" is defined below: not offered
  await ed.fill('y := ');
  await ed.pressSequentially('A');
  await expect(box).toBeHidden();                                           // "A(" is the whole name: nothing to complete
  await ed.fill('');
  await ed.pressSequentially('ne');                                         // a new name being typed: no suggestions
  await expect(box).toBeHidden();
});

test('templates insert their blocks below the sheet without errors, one undo step', async ({ app }) => {
  const { page } = app;
  await loadSheet(page, [head(20, 'My sheet'), math(70, "q := 1'mm")]);
  if (await page.locator('#palette').isHidden()) await page.click('#palBtn');
  for (const [label, n, checks] of [['Beam, central load', 13, 2], ['Shaft in torsion', 11, 1], ['Bolt (thread)', 9, 1],
    ['Fillet weld', 9, 1], ['Cross-sections', 18, 0]]) {
    const before = await page.evaluate(() => EngCalc.sheet.blocks.length), ok0 = await page.locator('.chk-ok').count();
    await page.locator('#palette button', { hasText: label }).click();
    await expect.poll(() => page.evaluate(() => EngCalc.sheet.blocks.length)).toBe(before + n);
    expect(await page.locator('.blk.has-err').count(), label).toBe(0);
    expect(await page.locator('.blk.cross').count(), label).toBe(0);        // nothing sticks out of a page
    expect(await page.locator('.chk-ok').count() - ok0, label).toBe(checks);
    await page.keyboard.press('Control+z');
    await expect.poll(() => page.evaluate(() => EngCalc.sheet.blocks.length)).toBe(before);
    await page.locator('#palette button', { hasText: label }).click();     // keep it for the overlap check
  }
  // blocks never overlap
  const overlap = await page.evaluate(() => {
    const rs = [...document.querySelectorAll('.blk')].map(e => e.getBoundingClientRect());
    return rs.some((a, i) => rs.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
  });
  expect(overlap).toBe(false);
});

test('constants insert their values at the cursor', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, 'E.1 := ')]);
  if (await page.locator('#palette').isHidden()) await page.click('#palBtn');
  const ed = await openEditor(page, ids[0]);
  await page.locator('#palette button', { hasText: 'E steel' }).click();
  await expect(ed).toHaveValue("E.1 := 210'GPa");
  await ed.pressSequentially(' + 0*');
  await page.locator('#palette button', { hasText: /^g$/ }).click();
  await expect(ed).toHaveValue("E.1 := 210'GPa + 0*9.80665'm/s^2");
});

test('a share link holds the sheet and opens it (with Undo back to the old one)', async ({ app }) => {
  const { page } = app;
  await loadSheet(page, [head(20, 'Shared'), math(70, "F := 4'kN"), math(120, 'F to N =')], { decimals: 2 });
  await page.evaluate(() => { EngCalc.sheet.blocks[0].fold = true; });
  const url = await page.evaluate(() => EngCalc.ShareLink.link());
  expect(url).toMatch(/^https:\/\/jumpfly21\.github\.io\/MekCalc\/kalkulator\.html#s=[A-Za-z0-9_-]+$/);
  await loadSheet(page, [math(20, 'other := 1')]);
  page.once('dialog', d => d.accept());
  await page.evaluate(h => { location.hash = h; }, url.slice(url.indexOf('#')));
  await expect.poll(() => srcs(page)).toEqual(['Shared', "F := 4'kN", 'F to N =']);
  expect(await page.evaluate(() => [location.hash, EngCalc.sheet.blocks[0].fold, document.querySelector('#decimals').value])).toEqual(['', true, '2']);
  await page.keyboard.press('Control+z');
  expect(await srcs(page)).toEqual(['other := 1']);
  // a broken link says so and leaves the sheet alone
  page.once('dialog', d => { expect(d.message()).toContain('readable'); d.accept(); });
  await page.evaluate(() => { location.hash = '#s=AAAA'; });
  await page.waitForTimeout(300);
  expect(await srcs(page)).toEqual(['other := 1']);
});

test('folding a section hides it, moves the rest up, keeps results, prints everything', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [head(20, '1. Data'), math(70, "a := 2'm"), math(120, 'b := 3*a ='), head(180, '2. Result'), math(230, 'c := b + a =')]);
  const top = () => page.locator(`#canvas .blk[data-id="${ids[3]}"]`).evaluate(e => Math.round(e.getBoundingClientRect().top));
  const t0 = await top();
  await block(page, ids[0]).hover();
  await block(page, ids[0]).locator('.fold').click();
  await expect(block(page, ids[1])).toBeHidden();
  await expect(block(page, ids[2])).toBeHidden();
  await expect(block(page, ids[0]).locator('.fold-n')).toHaveText('2 blocks folded');
  const zoom = await page.evaluate(() => { const t = document.getElementById('canvas').style.transform; const m = /scale\(([\d.]+)\)/.exec(t); return m ? +m[1] : 1; });
  expect(Math.round((t0 - await top()) / zoom)).toBe(110);                 // the next section moved up by the folded part
  expect((await resultText(page, ids[4])).replace(/\s/g, '')).toBe('8m');
  // saved with the sheet, printed unfolded
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('engcalc.sheet.v1')).blocks[0].fold)).toBe(true);
  await page.evaluate(() => { window.print = () => {}; });
  await page.click('#print');
  await page.locator('dialog[open] button.primary').first().click();
  const pv = await page.evaluate(() => [...document.querySelectorAll('#printView .blk')].map(e => [e.classList.contains('folded'), e.style.transform]));
  expect(pv.every(([f, t]) => !f && !t)).toBe(true);
  // unfold
  await page.locator(`#canvas .blk[data-id="${ids[0]}"] .fold`).click();
  await expect(page.locator(`#canvas .blk[data-id="${ids[1]}"]`)).toBeVisible();
  expect(await top()).toBe(t0);
});

test('a single click on empty grid only marks the spot; typing there or a double-click opens a block', async ({ app }) => {
  const { page } = app;
  await loadSheet(page, [math(20, 'a := 1')]);
  const c = await page.locator('#canvas').boundingBox();
  const count = () => page.evaluate(() => EngCalc.sheet.blocks.length);
  await page.mouse.click(c.x + 300, c.y + 300);
  await expect(page.locator('.gridmark')).toBeVisible();
  expect(await count()).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.gridmark')).toBeHidden();
  // typing starts the formula with what was typed, the colon still becomes :=
  await page.mouse.click(c.x + 300, c.y + 300);
  await page.keyboard.type("b: 2'mm");
  const ed = page.locator('.blk .ed');
  await expect(ed).toBeFocused();
  await expect(ed).toHaveValue("b:= 2'mm");
  await ed.press('Enter');
  await expect(page.locator('.blk .ed')).toHaveValue('');                    // Enter opened the next, empty block
  await expect(page.locator('.blk .ed')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect.poll(() => srcs(page)).toEqual(['a := 1', "b:= 2'mm"]);
  // "#" first makes a heading; a Polish letter with AltGr works as the first key
  await page.mouse.click(c.x + 300, c.y + 450);
  await page.keyboard.type('#Dane');
  await expect(page.locator('.blk.heading .ed')).toHaveValue('Dane');
  await page.keyboard.press('Escape');
  await page.mouse.click(c.x + 300, c.y + 550);
  await page.locator('body').dispatchEvent('keydown', { key: 'ą', code: 'KeyA', ctrlKey: true, altKey: true });
  await expect(page.locator('.blk .ed')).toHaveValue('ą');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // a double-click opens an empty block at once
  const n = await count();
  await page.mouse.dblclick(c.x + 300, c.y + 650);
  await expect(page.locator('.blk .ed')).toBeFocused();
  expect(await count()).toBe(n + 1);
  await page.keyboard.press('Escape');
  expect(await count()).toBe(n);
  // a click on a block still edits it
  await block(page, (await page.evaluate(() => EngCalc.sheet.blocks[0].id))).locator('.view').click();
  await expect(page.locator('.blk .ed')).toHaveValue('a := 1');
});

test('Ctrl+G turns the letter before the cursor into Greek and back', async ({ app }) => {
  const { page } = app;
  const ids = await loadSheet(page, [math(20, "s := 80'MPa")]);
  const ed = await openEditor(page, ids[0]);
  await ed.fill('');
  await ed.pressSequentially('s');
  await ed.press('Control+g');
  await expect(ed).toHaveValue('σ');
  await ed.pressSequentially('.max := 2*t');
  await ed.press('Control+g');
  await expect(ed).toHaveValue('σ.max := 2*τ');
  await ed.press('Control+g');
  await expect(ed).toHaveValue('σ.max := 2*t');
  await ed.pressSequentially(' + D');
  await ed.press('Control+g');
  await expect(ed).toHaveValue('σ.max := 2*t + Δ');
  await ed.press('Control+g');
  await ed.press('Control+g');                                            // "+ Δ" → "+ D" → "+ Δ"
  await ed.pressSequentially('1');
  await ed.press('Control+g');                                            // a digit has no Greek letter: nothing changes
  await expect(ed).toHaveValue('σ.max := 2*t + Δ1');
  // a selection is converted as a whole
  await ed.fill('abg');
  await ed.press('Home'); await ed.press('Shift+End');
  await ed.press('Control+g');
  await expect(ed).toHaveValue('αβγ');
});

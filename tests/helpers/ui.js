// UI helpers: drive the real app through its own controls (file inputs, clicks, keyboard).
import { expect } from '@playwright/test';

/** Import a sheet through the toolbar's JSON file input. Returns the new block ids in input order. */
export async function loadSheet(page, blocks, settings = {}) {
  const json = JSON.stringify({ app: 'EngCalc', version: 1, settings, blocks });
  await page.locator('#file').setInputFiles({ name: 'sheet.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await expect.poll(() => page.evaluate(() => EngCalc.sheet.blocks.length)).toBe(blocks.length);
  return page.evaluate(() => EngCalc.sheet.blocks.map(b => b.id));
}

export const block = (page, id) => page.locator(`.blk[data-id="${id}"]`);

/** The displayed result of a math block (the KaTeX .res part), whitespace-normalised. */
export async function resultText(page, id) {
  const res = block(page, id).locator('.res').first();
  if (!(await res.count())) return null;
  return (await res.innerText()).replace(/\s+/g, ' ').replace(/−/g, '-').trim();
}

/** Click a block to edit it (pointer down/up without moving), returns the editor input. */
export async function openEditor(page, id) {
  await block(page, id).locator('.view').click();
  const ed = block(page, id).locator('.ed');
  await expect(ed).toBeFocused();
  return ed;
}

/**
 * Commit an open editor with Enter, then cancel the empty block the app opens below with Escape.
 * Waits for the new block's editor to have focus first; an Escape sent earlier would leave it on the sheet.
 */
export async function commitEdit(page, ed, id) {
  await ed.press('Enter');
  await expect.poll(() => page.evaluate(i => {
    const el = document.activeElement;
    const b = el && el.closest && el.closest('.blk');
    return !!(b && el.classList.contains('ed') && b.dataset.id !== String(i));
  }, id)).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => EngCalc.sheet.blocks.filter(b => !String(b.src).trim()).length)).toBe(0);
}

/** Replace a block's source through the editor and commit (Enter, then drop the new empty block). */
export async function editBlock(page, id, text) {
  const ed = await openEditor(page, id);
  await ed.fill(text);
  await commitEdit(page, ed, id);
  await expect.poll(() => page.evaluate(i => EngCalc.sheet.blocks.find(b => b.id === i)?.src, id)).toBe(text);
}

/** Click a toolbar button and capture the file it saves. Returns { name, text }. */
export async function download(page, trigger) {
  const [dl] = await Promise.all([page.waitForEvent('download'), trigger()]);
  const stream = await dl.createReadStream();
  const chunks = [];
  for await (const c of stream) chunks.push(c);
  return { name: dl.suggestedFilename(), text: Buffer.concat(chunks).toString('utf8') };
}

/** Results of the current sheet as plain JSON, keyed by block order. */
export const sheetResults = page => page.evaluate(() => __T.sheet(EngCalc.sheet.blocks));
export const sheetBlocks = page =>
  page.evaluate(() => EngCalc.sheet.blocks.map(({ type, x, y, src }) => ({ type, x, y, src })));

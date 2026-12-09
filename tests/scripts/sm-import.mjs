import { chromium } from '@playwright/test';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { installSerializer } from '../helpers/serialize.js';
import { APP_URL } from '../helpers/app-url.js';
const xml = fs.readFileSync(process.argv[2], 'utf8');
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage();
await p.addInitScript(installSerializer);
await p.goto(APP_URL);
await p.waitForFunction(() => window.EngCalc && window.__T);
const out = await p.evaluate(x => {
  const o = EngCalc.SMathImport.parse(x);
  const blocks = o.blocks; const rs = __T.sheet(blocks.map(({type,x,y,src}) => ({type,x,y,src})));
  
  return blocks.map((b, i) => ({ type: b.type, src: b.src, r: rs[i] }));
}, xml);
for (const o of out) console.log(o.type.padEnd(6), o.src.padEnd(28), o.r ? JSON.stringify(o.r.value?.value ?? o.r.value) + (o.r.error ? '  ERR ' + o.r.error : '') : '');
await b.close();

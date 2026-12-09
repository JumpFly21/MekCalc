// Builds dist/index.html: ../mech-calc.html with mathjs, KaTeX and its fonts inlined,
// so the desktop app never needs the internet. Libraries are cached in vendor/ after
// the first download, so later builds work offline too.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, '..', 'mech-calc.html');
const VENDOR = path.join(here, 'vendor');
const DIST = path.join(here, 'dist');

const CDN = {
  math: 'https://cdnjs.cloudflare.com/ajax/libs/mathjs/13.2.0/math.min.js',
  katexJs: 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.js',
  katexCss: 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.css',
};

async function cached(url) {
  const file = path.join(VENDOR, url.replace(/^https:\/\//, '').replace(/[^\w.-]+/g, '_'));
  if (fs.existsSync(file)) return fs.readFileSync(file);
  let buf;
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
      buf = Buffer.from(await r.arrayBuffer());
      break;
    } catch (err) {
      if (attempt >= 4) throw err;
      console.warn(`retry ${attempt}: ${url} (${err.message})`);
    }
  }
  fs.mkdirSync(VENDOR, { recursive: true });
  fs.writeFileSync(file, buf);
  return buf;
}

const escRe = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const safeJs = js => js.replace(/<\/script/gi, '<\\/script');

let html = fs.readFileSync(SRC, 'utf8');
for (const u of Object.values(CDN)) if (!html.includes(u)) throw new Error('mech-calc.html no longer references ' + u);

const mjs = (await cached(CDN.math)).toString('utf8');
const kjs = (await cached(CDN.katexJs)).toString('utf8');
let css = (await cached(CDN.katexCss)).toString('utf8');
const base = CDN.katexCss.replace(/[^/]+$/, '');
const fonts = [...new Set([...css.matchAll(/url\((fonts\/[^)]+?\.woff2)\)/g)].map(m => m[1]))];
const data = {};
for (const f of fonts) data[f] = 'data:font/woff2;base64,' + (await cached(base + f)).toString('base64');
css = css.replace(/src:url\((fonts\/[^)]+?\.woff2)\) format\("woff2"\)(?:,url\([^)]*\) format\("[^"]*"\))*/g,
  (m, f) => (data[f] ? `src:url(${data[f]}) format("woff2")` : m));

html = html
  .replace(new RegExp(`<script src="${escRe(CDN.math)}"></script>`), () => `<script>${safeJs(mjs)}</script>`)
  .replace(new RegExp(`<script src="${escRe(CDN.katexJs)}"></script>`), () => `<script>${safeJs(kjs)}</script>`)
  .replace(new RegExp(`<link rel="stylesheet" href="${escRe(CDN.katexCss)}">`), () => `<style>${css}</style>`)
  .replace(/<script>window\.(?:math|katex) \|\| document\.write\([\s\S]*?\);<\/script>\n?/g, '');

if (/https?:\/\/(cdnjs|cdn\.jsdelivr)/.test(html.replace(/const CDN = \{[\s\S]*?\};/, ''))) {
  // Only SaveHTML's own CDN table may still name the CDNs (it is unused once the page is inlined).
  console.warn('warning: a CDN reference is left outside the SaveHTML table');
}
fs.mkdirSync(DIST, { recursive: true });
fs.writeFileSync(path.join(DIST, 'index.html'), html);
console.log(`dist/index.html: ${(html.length / 1048576).toFixed(2)} MB, ${fonts.length} fonts inlined`);

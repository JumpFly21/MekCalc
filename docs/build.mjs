// Builds the online version from ../desktop/dist/index.html (run desktop/build-frontend.mjs first):
// kalkulator.html = the app, przyklad.html = the app with the example sheet inside.
// usage: node docs/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = fs.readFileSync(path.join(here, '..', 'desktop', 'dist', 'index.html'), 'utf8');
const version = /APP_VERSION = '([\d.]+)'/.exec(app)[1];
const sheet = JSON.parse(fs.readFileSync(path.join(here, 'przyklad.json'), 'utf8'));
const data = JSON.stringify({ ...sheet, version, docId: 'przyklad-walek', savedAt: 1 }).replace(/</g, '\\u003c');
const cut = app.indexOf('</head>');
fs.writeFileSync(path.join(here, 'kalkulator.html'), app);
fs.writeFileSync(path.join(here, 'przyklad.html'),
  `${app.slice(0, cut)}<script type="application/json" id="engcalc-embedded">${data}</script>\n${app.slice(cut)}`);
console.log('docs built,', version);

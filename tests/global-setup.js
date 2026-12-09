// 1. Rebuild desktop/dist/index.html from mech-calc.html so the tests always see the current source.
// 2. Regenerate the oracle (SymPy / fractions / decimal) expectations if Python is available.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export default async function globalSetup() {
  execFileSync(process.execPath, [path.join(here, '..', 'desktop', 'build-frontend.mjs')], { stdio: 'inherit' });

  const out = path.join(here, 'fixtures', 'oracle.json');
  for (const py of ['python', 'py', 'python3']) {
    try {
      execFileSync(py, [path.join(here, 'oracle', 'oracle.py'), out], { stdio: 'inherit' });
      return;
    } catch (err) { /* try the next launcher */ }
  }
  if (fs.existsSync(out)) console.warn('[oracle] Python/SymPy not available: using the committed fixtures/oracle.json');
  else console.warn('[oracle] Python/SymPy not available and no fixtures/oracle.json: oracle tests will be skipped');
}

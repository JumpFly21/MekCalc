// file:// URL of the built app (desktop/dist/index.html), for the helper scripts in scripts/.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const APP_URL = pathToFileURL(path.join(here, '..', '..', 'desktop', 'dist', 'index.html')).href;

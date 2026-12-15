import { cp, mkdir, copyFile } from 'node:fs/promises';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pageRoutes } from '../src/page-routes.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
if (!process.env.VITE_BASE_PATH || process.env.VITE_BASE_PATH === '/') {
  await copyFile(new URL('../src/worker/_headers', import.meta.url), new URL('../dist/_headers', import.meta.url));
}
function publish(source) {
  const path = relative(root, source).split(sep).join('/');
  if (path === 'assets/uploads') return false;
  // Workshop runtime uses display WebP only; retain authoring originals in Git.
  if (path.startsWith('assets/images/magic-workshop/')) {
    return path === 'assets/images/magic-workshop/display' || path.endsWith('.webp');
  }
  return path !== 'assets/css' && !path.endsWith('.md');
}

// HTML is produced exclusively by Vite; only runtime/media and config are copied.
for (const path of ['config.json', 'assets']) {
  await cp(new URL(`../${path}`, import.meta.url), new URL(`../dist/${path}`, import.meta.url), { recursive: true, filter: publish });
}

// Directory indexes also support direct links on GitHub Pages.
for (const [id, route] of Object.entries(pageRoutes)) {
  const directory = new URL('../dist/' + route, import.meta.url);
  await mkdir(directory, { recursive: true });
  await copyFile(new URL('../dist/pages/' + id + '.html', import.meta.url), new URL('index.html', directory));
}

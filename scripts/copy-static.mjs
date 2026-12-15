import { cp, mkdir, copyFile, readFile } from 'node:fs/promises';
import { lstatSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pageRoutes } from '../src/page-routes.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
if (!process.env.VITE_BASE_PATH || process.env.VITE_BASE_PATH === '/') {
  await copyFile(new URL('../src/worker/_headers', import.meta.url), new URL('../dist/_headers', import.meta.url));
}
const spot = 'assets/images/spot-the-difference/';
const levels = JSON.parse(await readFile(new URL('../' + spot + 'levels/index.json', import.meta.url), 'utf8'));
const paintings = new Set(levels.flatMap(({ panels, mask }) => [...panels, mask]));

function publish(source) {
  const path = relative(root, source).split(sep).join('/');
  const stat = lstatSync(source);
  if (stat.isSymbolicLink() || path.split('/').some(part => part.startsWith('.'))) return false;
  // 標題、背景、游標與 JSON 已由 Vite 打包，只複製逐關下載的檔案。
  if (path.startsWith(spot)) {
    const file = path.slice(spot.length);
    return file === 'levels' || paintings.has(file);
  }
  if (path.startsWith('assets/images/magic-workshop/')) {
    return /^assets\/images\/magic-workshop\/display(?:\/[^/]+\.webp)?$/.test(path);
  }
  if (path === 'assets/images/char' || path === 'assets/images/site-mark.svg') return false;
  if (/^assets\/fonts\/site\/.*\.woff2$/.test(path)) return false;
  return stat.isDirectory() || /\.(webp|mp3|ogg|woff2|txt)$/.test(path)
    || /^assets\/js\/detective\/(cases\/)?[\w-]+\.js$/.test(path)
    || /^assets\/vendor\/(pixi\.esm\.min|sakuga-progress)\.js$/.test(path);
}

await copyFile(new URL('../config.json', import.meta.url), new URL('../dist/config.json', import.meta.url));
for (const path of ['assets/audio', 'assets/fonts', 'assets/images', 'assets/js/detective', 'assets/vendor']) {
  await cp(new URL(`../${path}`, import.meta.url), new URL(`../dist/${path}`, import.meta.url), { recursive: true, filter: publish });
}

// Directory indexes also support direct links on GitHub Pages.
for (const [id, route] of Object.entries(pageRoutes)) {
  const directory = new URL('../dist/' + route, import.meta.url);
  await mkdir(directory, { recursive: true });
  await copyFile(new URL('../dist/pages/' + id + '.html', import.meta.url), new URL('index.html', directory));
}

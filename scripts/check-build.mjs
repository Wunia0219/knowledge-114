import { readdir, readFile, access } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pageRoutes } from '../src/page-routes.ts';
const root = new URL('../', import.meta.url);
const base = process.env.VITE_BASE_PATH || '/';
const entries = ['index.html', ...(await readdir(new URL('pages/', root))).filter(p => p.endsWith('.html')).map(p => 'pages/' + p)];
for (const entry of entries) {
  const html = await readFile(new URL('dist/' + entry, root), 'utf8');
  assert.match(html, /id="root"/, entry + ' 必須使用 React root');
  assert.match(html, /type="module"[^>]+app-assets\//, entry + ' 必須載入 Vite 模組');
  assert.doesNotMatch(html, /原版|舊版|\/next\//);
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]*app-assets\/[^"#]+)"/g)) {
    assert.ok(url.startsWith(base), '錯誤的 base: ' + url);
    await access(new URL('dist/' + url.slice(base.length), root));
  }
}
for (const [id, route] of Object.entries(pageRoutes)) {
  assert.deepEqual(await readFile(new URL('dist/' + route + 'index.html', root)), await readFile(new URL('dist/pages/' + id + '.html', root)), route);
}
for (const path of [
  'next', 'pages/turbo-museum.html', 'pages/word-sort.html', 'pages/quick-quiz.html', 'assets/js/theme.js',
  'assets/js/upload.js', 'assets/css', 'assets/vendor/README.md', 'assets/vendor/pixi.min.js',
  'pages/class-rpg.html', 'pages/class-rpg-game.html', 'pages/detective-admin.html',
  'assets/js/class-rpg.js', 'assets/js/class-rpg-firebase.js', 'assets/js/class-rpg-game.js',
  'assets/js/class-rpg-model.js', 'assets/js/class-rpg-wander.js', 'assets/js/class-rpg-world-data.js', 'assets/js/detective/gate.js',
  'assets/js/detective/admin.js', 'assets/js/detective/code.js', 'pages/firestore.rules.txt', 'firestore.rules',
]) {
  await assert.rejects(access(new URL('dist/' + path, root)), path + ' 已停用，不可發布');
}
const workshop = 'assets/images/magic-workshop/';
const siteDir = 'assets/images/site/';
const spotDir = 'assets/images/spot-the-difference/';
const readManifest = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const siteArt = await readManifest('docs/world/art/site/display-manifest.json');
const workshopArt = await readManifest('docs/world/art/manifests/display-manifest.json');
const spotLevels = await readManifest(spotDir + 'levels/index.json');
assert.equal(spotLevels.length, 100);
assert.equal(new Set(spotLevels.map(level => level.id)).size, spotLevels.length);
assert.deepEqual((await readdir(new URL('dist/' + siteDir, root))).sort(), siteArt.map(({ file }) => file).sort(),
  '網站發布圖片必須與現役美術清單一致');
for (const path of [
  'config.json', 'assets/js/detective/engine.js', 'assets/js/detective/progress.js',
  'assets/vendor/pixi.esm.min.js', 'assets/audio/magic-workshop/bgm.mp3',
  'assets/vendor/sakuga-progress.js', 'assets/vendor/sakuga-LICENSE.txt',
  'assets/audio/spot-the-difference/joyride.mp3',
  ...siteArt.map(({ file }) => siteDir + file),
  ...workshopArt.assets.map(({ file }) => workshop + 'display/' + file),
]) {
  assert.deepEqual(await readFile(new URL(path, root)), await readFile(new URL('dist/' + path, root)), path);
}
for (const { id, panels, mask, revision, bytes } of spotLevels) {
  const digest = createHash('sha256');
  for (const [i, path] of [...panels, mask].entries()) {
    const file = await readFile(new URL('dist/' + spotDir + path, root));
    assert.deepEqual(file, await readFile(new URL(spotDir + path, root)), path);
    assert.equal(file.length, bytes[i], path);
    digest.update(file);
  }
  assert.equal(digest.digest('hex').slice(0, 12), revision, id);
}
for (const file of await readdir(new URL('dist/' + workshop, root), { recursive: true })) {
  assert.ok(file === 'display' || file.endsWith('.webp'), '工坊只發布顯示素材：' + file);
}
console.log(entries.length + ' 個 React 正式入口、base 與移除舊站檢查通過。');

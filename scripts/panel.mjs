import { build } from 'esbuild';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
const result = await build({
  entryPoints: ['ui/app.js'],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  legalComments: 'inline',
  metafile: true,
});
const html = await readFile('ui/index.html', 'utf8');
const script = result.outputFiles[0].text
  .replace(/\\u201[34]/gu, (mark) => mark.endsWith('4') ? ',' : '-')
  .replace(/<\/script/gi, '<\\/script');
if (!html.includes('/*PANEL*/')) throw Error('Missing script placeholder');
await writeFile(
  'src/panel.html',
  html.replace('/*PANEL*/', () => script),
);
const packages = new Set();
for (const file of Object.keys(result.metafile.inputs)) {
  const key = file.match(/^(.+\/)?node_modules\/(?:@[^/]+\/)?[^/]+/u)?.[0];
  if (key) packages.add(key);
}
const notices = [];
for (const folder of [...packages].sort()) {
  const pkg = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8'));
  const lic = (await readdir(folder)).find((path) => /^licen[cs]e(?:\.md|\.txt)?$/i.test(path));
  if (!lic) throw Error('Missing notice for ' + pkg.name);
  notices.push(pkg.name + ' ' + pkg.version + '\n' + (await readFile(join(folder, lic), 'utf8')).trim());
}
await writeFile('NOTICES.txt', notices.join('\n\n').replace(/[ \t]+$/gm, '') + '\n');

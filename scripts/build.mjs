import { build } from 'esbuild';
import { readFile, copyFile, writeFile } from 'node:fs/promises';
import './panel.mjs';
const licenses = [];
for (const [folder, face, dst] of [
  ['@fontsource-variable/manrope', 'manrope-latin-wght-normal.woff2', 'font'],
  ['@fontsource/ibm-plex-mono', 'ibm-plex-mono-latin-500-normal.woff2', 'mono'],
]) {
  await copyFile('node_modules/' + folder + '/files/' + face, 'docs/' + dst + '.woff2');
  licenses.push(folder + '\n' + (await readFile('node_modules/' + folder + '/LICENSE', 'utf8')));
}
licenses.push('Three.js\n' + (await readFile('node_modules/three/LICENSE', 'utf8')));
await writeFile(
  'docs/NOTICES.txt',
  licenses
    .join('\n\n')
    .trim()
    .replace(/[ \t]+$/gm, '') + '\n',
);
await build({
  entryPoints: ['src/app.js'],
  outfile: 'docs/main.js',
  format: 'esm',
  target: 'es2022',
  minify: true,
  bundle: true,
  legalComments: 'inline',
  banner: { js: '/*! TalkCAD Lite · MIT · Third-party licenses in NOTICES.txt */' },
});

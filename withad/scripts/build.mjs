// Bundles the runtime that ships inside generated sites and the WithAd front end.
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const common = { bundle: true, minify: true, target: ['es2022', 'safari16'], logLevel: 'warning', legalComments: 'none', tsconfigRaw: '{}' };
await Promise.all([
  build({ ...common, entryPoints: ['runtime/site.js'], format: 'iife', outfile: 'dist/runtime/site.js' }),
  build({ ...common, entryPoints: ['runtime/studio.js'], format: 'iife', globalName: 'Studio', outfile: 'dist/runtime/studio.js' }),
  ...(fs.existsSync('client/main.js') ? [build({ ...common, entryPoints: ['client/main.js'], format: 'iife', outfile: 'dist/client/main.js' }), build({ ...common, entryPoints: ['client/app.css'], outfile: 'dist/client/app.css', external: ['/fonts/*'] })] : []),
]);
console.log('built', fs.readdirSync('dist/runtime').map((f) => `${f} ${(fs.statSync('dist/runtime/' + f).size / 1024) | 0}KB`).join(', '));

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

// Models and studio light, wrapped as scripts (see runtime/real.js).
fs.mkdirSync('dist/runtime/models', { recursive: true });
for (const f of fs.readdirSync('assets/real')) if (/\.(glb|hdr|webp)$/.test(f)) { const n = f.replace(/\.\w+$/, ''); fs.writeFileSync(`dist/runtime/models/${n}.js`, `(window.STUDIO_FILES??={})[${JSON.stringify(n)}]=${JSON.stringify(fs.readFileSync('assets/real/' + f).toString('base64'))};`); }

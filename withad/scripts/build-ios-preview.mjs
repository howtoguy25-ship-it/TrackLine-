// Exports the app template for the browser once; the builder feeds it each customer's spec.
import { execSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = path.join(root, 'ios-template'), out = path.join(root, 'dist/app-preview'), env = { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' };
if (!fs.existsSync(path.join(dir, 'node_modules'))) execSync('npm ci --no-audit --no-fund', { cwd: dir, stdio: 'inherit', env });
fs.rmSync(out, { recursive: true, force: true }); execSync(`npx expo export --platform web --output-dir ${JSON.stringify(out)}`, { cwd: dir, stdio: 'inherit', env });

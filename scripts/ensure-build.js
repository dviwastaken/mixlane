// Builds the interface when web/dist is missing or older than its sources, so `npm start` just works
// after a fresh clone or a pull. Installs the web dependencies first if they are not there.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web');
const built = path.join(web, 'dist', 'index.html');

/** Newest modification time under a file or folder (0 when it does not exist). */
function newest(p) {
  let st;
  try { st = fs.statSync(p); } catch { return 0; }
  if (!st.isDirectory()) return st.mtimeMs;
  return fs.readdirSync(p).reduce((m, f) => Math.max(m, newest(path.join(p, f))), st.mtimeMs);
}

const sources = ['src', 'index.html', 'package.json', 'vite.config.ts', 'tsconfig.app.json'].map((f) => path.join(web, f))
  .concat(path.join(root, 'src', 'core')); // the interface bundles the shared core
const stale = !fs.existsSync(built) || fs.statSync(built).mtimeMs < Math.max(...sources.map(newest));
if (!stale) process.exit(0);

const run = (args) => {
  const r = spawnSync('npm', args, { cwd: web, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
console.log('Building the interface…');
if (!fs.existsSync(path.join(web, 'node_modules'))) run(['install']);
run(['run', 'build']);

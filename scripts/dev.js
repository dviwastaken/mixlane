// Dev loop: API server on a fixed port + Vite dev server that proxies to it.
// Both share one token so the page Vite serves can call the API.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiPort = 47891;
const env = { ...process.env, MIXLANE_TOKEN: randomBytes(12).toString('hex'), MIXLANE_API: `http://127.0.0.1:${apiPort}` };

const children = [
  spawn(process.execPath, [path.join(root, 'src/server/index.js'), '--port', String(apiPort)], { cwd: root, env, stdio: 'inherit' }),
  spawn(process.execPath, [path.join(root, 'web/node_modules/vite/bin/vite.js')], { cwd: path.join(root, 'web'), env, stdio: 'inherit' }),
];
const stop = () => children.forEach((c) => c.kill());
children.forEach((c) => c.on('exit', stop));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('exit', stop);

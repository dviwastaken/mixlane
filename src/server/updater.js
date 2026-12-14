import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pickUpdate, SETUP_ASSET } from '../core/update.js';

const REPO = 'dviwastaken/mixlane';
/** `gh` is how a private repository is read: it already holds the sign-in, nothing secret ships in the app. */
const GH = ['gh', 'C:\\Program Files\\GitHub CLI\\gh.exe'];

function runGh(args) {
  const attempt = (i) => new Promise((resolve, reject) => {
    execFile(GH[i], args, { windowsHide: true, timeout: 10 * 60_000, maxBuffer: 8e6 }, (err, stdout, stderr) => {
      if (err?.code === 'ENOENT' && i + 1 < GH.length) return attempt(i + 1).then(resolve, reject);
      err ? reject(Object.assign(new Error(stderr || err.message), { code: err.code })) : resolve(stdout);
    });
  });
  return attempt(0);
}

/** Starts `script` in a PowerShell that outlives this process. */
function runDetached(script, env) {
  spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script], {
    detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, ...env },
  }).unref();
}

const INSTALL = `Wait-Process -Id $env:ML_PID -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
Start-Process -FilePath $env:ML_SETUP -ArgumentList '/S' -Wait
Start-Process -FilePath $env:ML_EXE`;

/**
 * Looks for a newer GitHub release, downloads its installer, and runs it on request.
 * status: idle | checking | downloading | ready | current | error
 */
export function createUpdater({
  current, dir, onInstall, repo = REPO, gh = runGh, detached = runDetached, exe = process.execPath, pid = process.pid,
}) {
  const state = { status: 'idle', version: null };
  let file = null;
  let first = null;
  let every = null;
  const set = (status, version = state.version) => Object.assign(state, { status, version });

  const tidy = (keep) => {
    for (const n of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
      if (n !== keep && SETUP_ASSET.test(n)) fs.rmSync(path.join(dir, n), { force: true });
    }
  };

  async function check() {
    if (state.status === 'checking' || state.status === 'downloading') return state;
    set('checking');
    try {
      const release = JSON.parse(await gh(['api', `repos/${repo}/releases/latest`]));
      const up = pickUpdate(release, current);
      if (!up) return set('current', null), state;
      const target = path.join(dir, up.name);
      if (!(fs.existsSync(target) && fs.statSync(target).size === up.size)) {
        set('downloading', up.version);
        fs.mkdirSync(dir, { recursive: true });
        await gh(['release', 'download', up.tag, '-R', repo, '-p', up.name, '-D', dir, '--clobber']);
        if (!fs.existsSync(target) || fs.statSync(target).size !== up.size) {
          fs.rmSync(target, { force: true });
          throw new Error('incomplete-download');
        }
      }
      tidy(up.name);
      file = target;
      return set('ready', up.version), state;
    } catch (e) {
      file = null;
      return set('error', null), Object.assign(state, { reason: e.code === 'ENOENT' ? 'no-gh' : e.message.slice(0, 200) });
    }
  }

  /** Quit-and-install: a detached script waits for this process to end, runs the installer, starts the new app. */
  function install() {
    if (state.status !== 'ready' || !file || !fs.existsSync(file)) throw Object.assign(new Error('no-update'), { code: 'no-update' });
    detached(INSTALL, { ML_PID: String(pid), ML_SETUP: file, ML_EXE: exe });
    onInstall?.();
  }

  /** Check shortly after launch, then every few hours. */
  function start({ delay = 8_000, period = 6 * 3_600_000 } = {}) {
    const run = () => void check();
    first = setTimeout(run, delay).unref();
    every = setInterval(run, period).unref();
  }
  const stop = () => {
    clearTimeout(first);
    clearInterval(every);
  };

  return { state, check, install, start, stop };
}

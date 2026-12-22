import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream';
import { SettingsStore } from './settings.js';
import { RatingStore, scanRoots } from './library.js';
import { ffmpegDetected, ffmpegInfo, ffmpegPaths } from './ffmpeg.js';
import { probe } from './probe.js';
import { Jobs, JobError } from './jobs.js';
import { extractTracks, makeProxy, cacheFile, CACHE_FILE, CACHE_KEY, pruneCache } from './tracks.js';
import { runExport, cleanupExports } from './exporter.js';
import { saveDialog, folderDialog, filesDialog, recycle, revealInExplorer } from './native.js';
import { isVideoFile } from '../core/media.js';
import { isInside, pathKey } from './paths.js';
import { createUpdater } from './updater.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WEB = path.join(ROOT, 'web', 'dist');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.mp4': 'video/mp4',
  '.m4v': 'video/mp4', '.mkv': 'video/x-matroska', '.mov': 'video/quicktime', '.ts': 'video/mp2t',
  '.m2ts': 'video/mp2t', '.avi': 'video/x-msvideo', '.wmv': 'video/x-ms-wmv', '.mpg': 'video/mpeg', '.mpeg': 'video/mpeg',
};

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(data);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 1_000_000) throw new HttpError(413, 'too-large');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'bad-json');
  }
}

const READ_CHUNK = 512 * 1024; // clips are large and local: fewer, bigger reads

/** Send a file and close it when the browser drops the request, as it does on every seek (pipe() would leave it open). */
const stream = (file, res, range = {}) =>
  pipeline(fs.createReadStream(file, { ...range, highWaterMark: READ_CHUNK }), res, () => {});

/** Serve a file with HTTP Range support (needed for seeking in <video> and <audio>). */
function serveFile(req, res, file) {
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    throw new HttpError(404, 'not-found');
  }
  if (!st.isFile()) throw new HttpError(404, 'not-found');
  const type = MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  const base = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-store' };
  if (!m) {
    res.writeHead(200, { ...base, 'content-length': st.size });
    if (req.method === 'HEAD') return res.end();
    return stream(file, res);
  }
  let start = m[1] === '' ? Math.max(0, st.size - Number(m[2])) : Number(m[1]);
  let end = m[1] === '' || m[2] === '' ? st.size - 1 : Math.min(Number(m[2]), st.size - 1);
  if (start > end || start >= st.size) {
    res.writeHead(416, { 'content-range': `bytes */${st.size}` });
    return res.end();
  }
  res.writeHead(206, { ...base, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
  if (req.method === 'HEAD') return res.end();
  stream(file, res, { start, end });
}

const NOT_BUILT = '<!doctype html><meta charset="utf-8"><title>Mixlane</title><body style="font:16px system-ui;background:#1f2326;color:#cdd2c9;padding:2rem"><p>The interface is not built yet.</p><pre>npm run build</pre>';

export async function startServer({
  port = 0, host = '127.0.0.1', settings = new SettingsStore(), ratings = new RatingStore(),
  token = process.env.MIXLANE_TOKEN || randomBytes(24).toString('hex'), // fixed token lets the Vite dev server share it
  uiDir = WEB, // the built interface (web/dist); tests point it at a fixture
  updates = null, // desktop shell only: { onInstall, ...createUpdater overrides } turns on the release check
} = {}) {
  const jobs = new Jobs();
  const opened = new Set(); // files the user picked or opened; the only files outside the library roots we serve
  let boundPort = 0;
  const updater = updates && createUpdater({
    current: VERSION, dir: path.join(process.env.APPDATA ?? os.tmpdir(), 'mixlane', 'update'), ...updates,
  });

  const allowed = (p) =>
    typeof p === 'string' && path.isAbsolute(p) && isVideoFile(p) &&
    (opened.has(pathKey(p)) || settings.get().roots.some((r) => isInside(p, r)));
  const mustAllow = (p) => {
    if (!allowed(p)) throw new HttpError(403, 'path-not-allowed');
    if (!fs.existsSync(p)) throw new HttpError(404, 'not-found');
    return p;
  };
  const register = (p) => opened.add(pathKey(p));
  /** Split the audio tracks of a clip; asking again while it runs joins the same job. */
  const startTracks = async (p) => {
    const media = await probe(p);
    const st = fs.statSync(p);
    return jobs.start('tracks', (ctx) => extractTracks(p, media.audio.length, ctx), { key: `tracks|${pathKey(p)}|${st.mtimeMs}` });
  };

  const api = {
    'GET /api/state': async () => {
      // the version and the encoders take a while to find out: null / [] until GET /api/ffmpeg has done it
      const f = ffmpegDetected() ?? { available: ffmpegPaths().available, version: null, encoders: [] };
      return {
        version: VERSION, platform: process.platform, settings: settings.get(),
        ffmpeg: { available: f.available, version: f.version, encoders: f.encoders },
      };
    },
    'GET /api/ffmpeg': async () => {
      const f = await ffmpegInfo();
      return { available: f.available, version: f.version, encoders: f.encoders };
    },
    'PUT /api/settings': async (_q, body) => settings.update(body),
    'GET /api/library': async () => {
      const s = settings.get();
      return { roots: s.roots, clips: await scanRoots(s.roots, ratings) };
    },
    'POST /api/roots/add': async (_q, { path: p }) => {
      if (!p || !fs.existsSync(p) || !fs.statSync(p).isDirectory()) throw new HttpError(400, 'not-a-folder');
      return settings.update({ roots: [...settings.get().roots, path.resolve(p)] });
    },
    'POST /api/roots/remove': async (_q, { path: p }) =>
      settings.update({ roots: settings.get().roots.filter((r) => pathKey(r) !== pathKey(p)) }),
    'POST /api/rating': async (_q, { path: p, rating }) => ({ rating: ratings.set(mustAllow(p), rating) }),
    'POST /api/delete': async (_q, { path: p }) => {
      await recycle(mustAllow(p));
      return { ok: true };
    },
    'POST /api/open': async (_q, { path: p }) => {
      if (!p || !path.isAbsolute(p) || !isVideoFile(p) || !fs.existsSync(p)) throw new HttpError(400, 'not-a-video');
      register(p);
      settings.pushRecent(p);
      return probe(p);
    },
    'POST /api/tracks': async (_q, { path: p }) => {
      mustAllow(p);
      return { jobId: await startTracks(p) };
    },
    'POST /api/proxy': async (_q, { path: p }) => {
      mustAllow(p);
      return { jobId: jobs.start('proxy', (ctx) => makeProxy(p, ctx), { key: `proxy|${pathKey(p)}` }) };
    },
    'POST /api/export': async (_q, body) => {
      mustAllow(body.path);
      const s = settings.get().export;
      const req = { ...s, ...body };
      return {
        jobId: jobs.start('export', async (ctx) => {
          const r = await runExport(req, ctx);
          if (r.kept) register(r.output); // so "show in folder" works on the result
          return r;
        }),
      };
    },
    'POST /api/ffmpeg/install': async () => {
      if (process.platform !== 'win32') throw new HttpError(400, 'unsupported-platform');
      const jobId = jobs.start('install', (ctx) => new Promise((resolve, reject) => {
        const c = spawn('winget', ['install', '-e', '--id', 'Gyan.FFmpeg', '--accept-package-agreements', '--accept-source-agreements'],
          { windowsHide: true, stdio: 'ignore' });
        ctx.signal.addEventListener('abort', () => c.kill());
        c.on('error', () => reject(new JobError('winget-missing')));
        c.on('close', async (code) => {
          const info = await ffmpegInfo({ refresh: true });
          code === 0 || info.available ? resolve({ available: info.available }) : reject(new JobError('install-failed', String(code)));
        });
      }));
      return { jobId };
    },
    'POST /api/ffmpeg/refresh': async () => {
      const f = await ffmpegInfo({ refresh: true });
      return { available: f.available, version: f.version, encoders: f.encoders };
    },
    'GET /api/update': async () => (updater ? { ...updater.state } : { status: 'off' }),
    'POST /api/update/install': async () => {
      if (!updater) throw new HttpError(404, 'no-update');
      try {
        updater.install();
      } catch (e) {
        throw new HttpError(409, e.code ?? 'no-update');
      }
      return { ok: true };
    },
    'POST /api/dialog/save': async (_q, body) => ({ path: await saveDialog(body) }),
    'POST /api/dialog/folder': async () => ({ path: await folderDialog() }),
    'POST /api/dialog/files': async () => {
      const files = (await filesDialog()).filter(isVideoFile);
      files.forEach(register);
      return { files };
    },
    'POST /api/reveal': async (_q, { path: p }) => {
      await revealInExplorer(mustAllow(p));
      return { ok: true };
    },
  };

  const server = http.createServer(async (req, res) => {
    try {
      const host = (req.headers.host ?? '').toLowerCase();
      if (host !== `127.0.0.1:${boundPort}` && host !== `localhost:${boundPort}`) throw new HttpError(403, 'bad-host');
      const url = new URL(req.url, 'http://x');
      const authed = () => {
        if ((req.headers['x-mixlane-token'] ?? url.searchParams.get('t')) !== token) throw new HttpError(401, 'unauthorized');
      };

      if (url.pathname === '/' && req.method === 'GET') {
        const index = path.join(uiDir, 'index.html');
        if (!fs.existsSync(index)) {
          res.writeHead(503, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
          return res.end(NOT_BUILT);
        }
        const html = fs.readFileSync(index, 'utf8').replace('__TOKEN__', token);
        res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
        return res.end(html);
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        const f = path.join(uiDir, decodeURIComponent(url.pathname));
        // built assets (hashed names) may live in sub folders; never leave the UI folder
        if (isInside(f, uiDir) && /\.(js|css|svg|woff2?|png|ico|json)$/.test(f) && fs.existsSync(f)) {
          return serveFile(req, res, f);
        }
      }

      if (url.pathname === '/media') {
        authed();
        return serveFile(req, res, mustAllow(url.searchParams.get('path')));
      }
      const cm = /^\/cache\/([0-9a-f]{16})\/([\w.]+)$/.exec(url.pathname);
      if (cm) {
        authed();
        if (!CACHE_KEY.test(cm[1]) || !CACHE_FILE.test(cm[2])) throw new HttpError(404, 'not-found');
        return serveFile(req, res, cacheFile(cm[1], cm[2]));
      }

      const jm = /^\/api\/job\/([\w-]+)(\/cancel)?$/.exec(url.pathname);
      if (jm) {
        authed();
        if (jm[2] && req.method === 'POST') return sendJson(res, 200, { ok: jobs.cancel(jm[1]) });
        const j = jobs.get(jm[1]);
        if (!j) throw new HttpError(404, 'no-job');
        return sendJson(res, 200, j);
      }

      const handler = api[`${req.method} ${url.pathname}`];
      if (!handler) throw new HttpError(404, 'not-found');
      authed();
      const body = req.method === 'GET' ? {} : await readJson(req);
      return sendJson(res, 200, await handler(url.searchParams, body));
    } catch (e) {
      if (res.headersSent) return res.destroy();
      const status = e instanceof HttpError ? e.status : 500;
      sendJson(res, status, { error: { code: e.code ?? 'internal', message: e.message } });
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  boundPort = server.address().port;
  setTimeout(() => {
    try { cleanupExports(); pruneCache(); } catch { /* best effort */ }
  }, 10_000).unref(); // housekeeping stays out of the way of the first clip
  updater?.start(updates.timing);

  return {
    url: `http://127.0.0.1:${boundPort}/`,
    token,
    server,
    /** The page is about to open this clip: do the slow part while it loads. Errors surface when it really opens it. */
    prepare: (p) => probe(p).then((media) => (media.audio.length > 1 ? startTracks(p) : null)).catch(() => null),
    close: () => new Promise((r) => { updater?.stop(); server.closeAllConnections?.(); server.close(r); }),
  };
}

// `node src/server/index.js [--port N] [--open]`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const pi = args.indexOf('--port');
  const { url } = await startServer({ port: pi >= 0 ? Number(args[pi + 1]) : 47890 }).catch(async (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    return startServer({ port: 0 });
  });
  console.log(`Mixlane: ${url}`);
  if (args.includes('--open') && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { windowsHide: true, stdio: 'ignore' });
}

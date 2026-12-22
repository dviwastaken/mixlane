import { app, BrowserWindow, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/server/index.js';
import { filesFromArgv } from './launch-files.js';

const here = path.dirname(fileURLToPath(import.meta.url));

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

// a packaged app looks for a newer release; `npm run desktop` does not
const starting = gotLock ? startServer({ port: 0, updates: app.isPackaged ? { onInstall: () => app.quit() } : null }) : null;
let server;
let win;
let loaded = false; // the page (and its preload) can receive files
const waiting = []; // files asked for before that: a message sent to a page that is still loading is lost

function send(files) {
  if (files.length) void starting?.then((s) => files.forEach(s.prepare)); // while the window loads, not after it
  if (loaded && win) files.forEach((f) => win.webContents.send('open-file', f));
  else waiting.push(...files);
}
send(filesFromArgv(process.argv.slice(1)));

async function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 720, minHeight: 480, backgroundColor: '#1f2326', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
      autoplayPolicy: 'no-user-gesture-required', // audio graph must start with the first play click
    },
  });
  win.on('closed', () => { win = null; });
  server = await starting;
  // Only the local app may load; anything else opens in the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url) && !url.startsWith(server.url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(server.url)) e.preventDefault();
  });
  await win.loadURL(server.url);
  loaded = true;
  send(waiting.splice(0)); // the preload keeps them until the page asks
}

app.whenReady().then(() => gotLock && createWindow());
// A second launch (another "Open with Mixlane") hands its files to the window that is already open.
app.on('second-instance', (_e, argv, cwd) => {
  if (win?.isMinimized()) win.restore();
  win?.focus();
  send(filesFromArgv(argv.slice(1), cwd));
});
app.on('window-all-closed', async () => {
  await server?.close();
  app.quit();
});

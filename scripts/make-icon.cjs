// Draws the app icon (three faders, in the palette of the interface) and writes build/icon.png.
// Run with: node_modules/electron/dist/electron.exe scripts/make-icon.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const channels = ['#e27d9b', '#46b5a5', '#8b93f2'];
const slotX = [146, 256, 366];
const capY = [150, 250, 196];
const caps = slotX.map((x, i) => `
  <rect x="${x - 7}" y="96" width="14" height="320" rx="7" fill="#0b0d0e"/>
  <rect x="${x - 38}" y="${capY[i]}" width="76" height="104" rx="12" fill="url(#cap)"/>
  <rect x="${x - 38}" y="${capY[i] + 48}" width="76" height="9" fill="${channels[i]}"/>`).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="cap" x1="0" x2="1"><stop offset="0" stop-color="#aeb0a9"/><stop offset=".38" stop-color="#e7e7df"/><stop offset=".62" stop-color="#d6d7ce"/><stop offset="1" stop-color="#a2a59d"/></linearGradient></defs>
  <rect x="16" y="16" width="480" height="480" rx="104" fill="#1f2326"/>
  <rect x="17" y="17" width="478" height="478" rx="103" fill="none" stroke="#333b40" stroke-width="2"/>${caps}
</svg>`;

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 512, height: 512, show: false, transparent: true, frame: false, useContentSize: true, webPreferences: { offscreen: false } });
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<style>html,body{margin:0;background:transparent;overflow:hidden}</style>${svg}`));
  await new Promise((r) => setTimeout(r, 400));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
  fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon.png'), img.toPNG());
  console.log('icon written', img.getSize());
  app.quit();
});

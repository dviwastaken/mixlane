// What the page may ask of the desktop shell: turn a dropped File into its real path, and hear about files
// the app was asked to open (command line, "Open with Mixlane", a second launch).
const { contextBridge, webUtils, ipcRenderer } = require('electron');

let handler = null;
const queue = []; // files that arrive before the page is ready to take them

ipcRenderer.on('open-file', (_e, file) => {
  if (typeof file !== 'string') return;
  if (handler) handler(file);
  else queue.push(file);
});

contextBridge.exposeInMainWorld('mixlaneNative', {
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || null;
    } catch {
      return null;
    }
  },
  onOpenFile: (cb) => {
    handler = cb;
    queue.splice(0).forEach(cb);
  },
});

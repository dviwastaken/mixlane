// Exposes the one thing a browser cannot do: turn a dropped File into its real path.
const { contextBridge, webUtils } = require('electron');

contextBridge.exposeInMainWorld('mixlaneNative', {
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || null;
    } catch {
      return null;
    }
  },
});

import { execFile } from 'node:child_process';

/** Put a file on the Windows clipboard (as a file, so it pastes into chats). */
export function copyFileToClipboard(filePath) {
  if (process.platform !== 'win32') return Promise.reject(new Error('clipboard-unsupported'));
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-STA', '-Command', 'Set-Clipboard -LiteralPath $env:MIXLANE_FILE'],
      { windowsHide: true, env: { ...process.env, MIXLANE_FILE: filePath }, timeout: 20000 },
      (err, _out, stderr) => (err ? reject(new Error(stderr || err.message)) : resolve()),
    );
  });
}

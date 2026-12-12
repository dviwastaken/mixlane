import { execFile } from 'node:child_process';

const HEAD = `[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$o = New-Object System.Windows.Forms.Form -Property @{TopMost=$true;ShowInTaskbar=$false;Opacity=0;StartPosition='CenterScreen';Width=1;Height=1}
$o.Show()
`;

function ps(script, env = {}) {
  if (process.platform !== 'win32') return Promise.reject(new Error('unsupported-platform'));
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', script],
      { windowsHide: true, env: { ...process.env, ...env }, timeout: 10 * 60_000, maxBuffer: 4e6 },
      (err, stdout, stderr) => (err ? reject(new Error(stderr || err.message)) : resolve(stdout.trim())),
    );
  });
}

const VIDEO_FILTER = 'Video|*.mp4;*.m4v;*.mkv;*.avi;*.wmv;*.mov;*.webm;*.mpg;*.mpeg;*.ts;*.m2ts|All files|*.*';

/** Native Save dialog. Resolves a path or null when cancelled. */
export async function saveDialog({ dir = '', name = '' } = {}) {
  const out = await ps(
    HEAD + `$d = New-Object System.Windows.Forms.SaveFileDialog
$d.Filter = 'MP4|*.mp4|Matroska|*.mkv|QuickTime|*.mov|MPEG-TS|*.ts'
$d.FileName = $env:ML_NAME; if ($env:ML_DIR) { $d.InitialDirectory = $env:ML_DIR }
$d.OverwritePrompt = $true
if ($d.ShowDialog($o) -eq 'OK') { $d.FileName }; $o.Close()`,
    { ML_NAME: name, ML_DIR: dir },
  );
  return out || null;
}

export async function folderDialog() {
  const out = await ps(
    HEAD + `$d = New-Object System.Windows.Forms.FolderBrowserDialog
if ($d.ShowDialog($o) -eq 'OK') { $d.SelectedPath }; $o.Close()`,
  );
  return out || null;
}

export async function filesDialog() {
  const out = await ps(
    HEAD + `$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Multiselect = $true; $d.Filter = $env:ML_FILTER
if ($d.ShowDialog($o) -eq 'OK') { $d.FileNames }; $o.Close()`,
    { ML_FILTER: VIDEO_FILTER },
  );
  return out ? out.split(/\r?\n/).filter(Boolean) : [];
}

/** Send a file to the Recycle Bin (never a hard delete). */
export function recycle(filePath) {
  return ps(
    `Add-Type -AssemblyName Microsoft.VisualBasic
[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:ML_FILE,'OnlyErrorDialogs','SendToRecycleBin')`,
    { ML_FILE: filePath },
  );
}

export function revealInExplorer(filePath) {
  return new Promise((resolve) => {
    execFile('explorer.exe', [`/select,${filePath}`], { windowsHide: false }, () => resolve());
  });
}

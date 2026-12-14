/** Installer asset name: Mixlane-Setup-1.2.3.exe */
export const SETUP_ASSET = /^Mixlane-Setup-(\d+\.\d+\.\d+)\.exe$/;

const parts = (v) => String(v).replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);

/** -1, 0 or 1 like a comparator; "v1.2.0" and "1.2" compare as expected. */
export function compareVersions(a, b) {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/**
 * What a GitHub release (REST shape) offers over `current`: its version and installer, or null when it is not
 * newer, is a draft or pre-release, or ships no installer.
 */
export function pickUpdate(release, current) {
  if (!release || release.draft || release.prerelease) return null;
  const version = String(release.tag_name ?? '').replace(/^v/i, '');
  if (!/^\d+\.\d+\.\d+$/.test(version) || compareVersions(version, current) <= 0) return null;
  const asset = (release.assets ?? []).find((a) => SETUP_ASSET.exec(a.name)?.[1] === version && a.state !== 'new');
  return asset ? { version, tag: release.tag_name, name: asset.name, size: asset.size } : null;
}

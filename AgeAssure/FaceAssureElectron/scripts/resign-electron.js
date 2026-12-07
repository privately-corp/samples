// Re-signs the locally installed Electron.app with an ad-hoc signature after `npm install`.
// Electron's release builds are ad-hoc signed and not notarized, so Gatekeeper may refuse to open
// them. Re-signing on this Mac makes the copy pass the local check. This is best-effort: failures
// only print a warning, and the script never fails the install.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

if (process.platform !== 'darwin') process.exit(0);

const appPath = path.join(__dirname, '..', 'node_modules', 'electron', 'dist', 'Electron.app');
if (!fs.existsSync(appPath)) {
  console.warn(`[resign-electron] ${appPath} not found, skipping`);
  process.exit(0);
}

try {
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'pipe' });
  console.log('[resign-electron] Re-signed Electron.app with an ad-hoc signature');
} catch (err) {
  const detail = err.stderr ? err.stderr.toString().trim() : err.message;
  console.warn(`[resign-electron] Could not re-sign Electron.app: ${detail}`);
  console.warn('[resign-electron] If macOS blocks the app, open it via right-click > Open, or allow it in System Settings > Privacy & Security.');
}

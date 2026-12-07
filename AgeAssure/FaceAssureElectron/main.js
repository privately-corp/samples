const { app, BrowserWindow, ipcMain, session, systemPreferences } = require('electron');
const path = require('path');

// Backend: ../FaceAssureSimpleBackend, running locally by default. Override with FACEASSURE_BACKEND_URL=http://... npm start
const BACKEND_URL = (process.env.FACEASSURE_BACKEND_URL || 'http://localhost:3000').replace(/\/+$/, '');

// Origins of the FaceAssure page that may use the camera. The origin of every session URL
// returned by the backend is added dynamically (so preprod / custom hosts work too).
const cameraOrigins = new Set([
  'https://d3uzgdvqm1omdf.cloudfront.net',
  'https://prod-fa.privately.swiss',
  'https://d3ogqhtsivkon3.cloudfront.net',
  'https://preprod-on-browser.privately.swiss',
]);

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

async function backend(pathname, init) {
  const res = await fetch(`${BACKEND_URL}${pathname}`, init);
  if (!res.ok) throw new Error(`Backend returned HTTP ${res.status}`);
  return res.json();
}

function registerIpc() {
  // Asks the backend to sign a JWT; returns the FaceAssure URL (with ?token=...) to embed.
  ipcMain.handle('session:create', async (_event, { age = 18 } = {}) => {
    const created = await backend('/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ age }),
    });
    const origin = originOf(created.url);
    if (origin) cameraOrigins.add(origin);
    return created;
  });
}

function registerCameraPermissions() {
  const ses = session.defaultSession;

  const isAllowed = (permission, originOrUrl) =>
    permission === 'media' && cameraOrigins.has(originOf(originOrUrl) || originOrUrl);

  // The page requests the camera from within the embedded iframe.
  ses.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    callback(isAllowed(permission, details.requestingUrl));
  });
  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) =>
    isAllowed(permission, requestingOrigin)
  );
}

function createWindow() {
  const win = new BrowserWindow({
    width: 960,
    height: 760,
    title: 'FaceAssure Demo',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  registerIpc();
  registerCameraPermissions();

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });

  // Triggers the macOS camera prompt up front. A packaged app also needs NSCameraUsageDescription
  // (e.g. electron-builder's mac.extendInfo).
  if (process.platform === 'darwin') {
    systemPreferences.askForMediaAccess('camera').catch(() => false);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

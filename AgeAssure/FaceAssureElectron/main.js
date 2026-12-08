const { app, BrowserWindow, ipcMain, session, systemPreferences } = require('electron');
const path = require('path');

// Backend: ../FaceAssureSimpleBackend, running locally by default. Override with FACEASSURE_BACKEND_URL=http://... npm start
const BACKEND_URL = (process.env.FACEASSURE_BACKEND_URL || 'http://localhost:3000').replace(/\/+$/, '');

/** True when the URL/origin belongs to *.privately.swiss (the only hosts allowed to use the camera). */
function isPrivatelyOrigin(originOrUrl) {
  try {
    const host = new URL(originOrUrl).hostname;
    return host === 'privately.swiss' || host.endsWith('.privately.swiss');
  } catch {
    return false;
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
    return backend('/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ age }),
    });
  });
}

function registerCameraPermissions() {
  const ses = session.defaultSession;

  const isAllowed = (permission, originOrUrl) =>
    permission === 'media' && isPrivatelyOrigin(originOrUrl);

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

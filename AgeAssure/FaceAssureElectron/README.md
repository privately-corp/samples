# FaceAssure demo: Electron

An Electron app that embeds the FaceAssure managed page in an `<iframe>` and shows the age range the backend receives.

1. Asks the [backend](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend) for a session (`POST /sessions`): it returns the page URL with a signed `?token=`.
2. Loads that URL in an iframe (850x600, the recommended desktop size).
3. Shows the page. The result goes to the webhook URL configured in the backend, not to the app, so there is nothing to poll.

The app never reads the result from the page itself.

## Requirements

- Node 22.12 or later (needed by the Electron 45 installer). With nvm: `nvm use 22`.
- The [backend](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend) running (`npm install && npm start`)

## Run

```bash
npm install
npm start
```

The backend is `http://localhost:3000` by default. To use another one:

```bash
FACEASSURE_BACKEND_URL=http://192.168.0.10:3000 npm start
```

## Notes

- The renderer has no Node access. It talks to the backend through the IPC calls exposed in `preload.js`, and
  `main.js` performs the HTTP requests.
- Camera: `main.js` grants the `media` permission only to the origin of the page returned by the backend (plus the known
  FaceAssure hosts), and asks macOS for camera access at startup. The iframe has `allow="camera"`. A packaged app also needs
  `NSCameraUsageDescription` (for example with electron-builder's `mac.extendInfo`).
- **macOS Gatekeeper:** Electron's release build is ad-hoc signed and not notarized, so macOS can refuse to open the
  copy installed by npm ("`Electron.app` was not opened because it contains malware"). `npm install` runs
  `scripts/resign-electron.js`, which re-signs it locally. If macOS still blocks it, right-click
  `node_modules/electron/dist/Electron.app` > Open, or use System Settings > Privacy & Security > Open Anyway.

## Code

| File | Role |
| --- | --- |
| `main.js` | Window, backend calls over IPC, camera permission |
| `preload.js` | The small API exposed to the renderer |
| `renderer/` | UI and the flow: create session, show page |

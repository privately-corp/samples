# FaceAssure demo: Rust (macOS)

A Rust desktop app that loads the FaceAssure managed page in a system web view (WKWebView, through
[`wry`](https://crates.io/crates/wry) and [`tao`](https://crates.io/crates/tao)) and shows the age range the backend
receives.

1. Asks the [backend](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend) for a session (`POST /sessions`): it returns the page URL with a signed `?token=`.
2. Loads that URL in the web view. A small "Close" button is overlaid on the page to get back to the start screen.
3. Shows the page. The result goes to the webhook URL configured in the backend, not to the app, so there is nothing to poll.

The app never reads the result from the page itself.

## Requirements

- macOS 12 or later
- A recent Rust toolchain: [rustup.rs](https://rustup.rs), then `rustup update stable`
- The [backend](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend) running (`npm install && npm start`)

## Run

```bash
./scripts/bundle-macos.sh                 # builds target/bundle/FaceAssure Demo.app
open "target/bundle/FaceAssure Demo.app"
```

The backend is `http://localhost:3000` by default. To use another one:

```bash
open --env FACEASSURE_BACKEND_URL=http://192.168.0.10:3000 "target/bundle/FaceAssure Demo.app"
```

`cargo run` also works to look at the interface, but use the `.app` for a real age check. macOS only offers the
camera to an app whose `Info.plist` has `NSCameraUsageDescription`, which the bundle script adds. The script signs the
app ad hoc, which is enough to run it on the Mac that built it (not notarized, not for distribution).

## Notes

- Camera: the permission handler allows the camera and denies everything else. macOS still shows its own one-time prompt.
- The "Close" button comes from a script injected into every `http(s)` page (main frame only).
- The code is a single file, `src/main.rs`: the window, the screens (plain HTML strings), and a worker thread that
  asks the backend for the session.

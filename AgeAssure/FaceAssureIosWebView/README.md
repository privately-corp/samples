# FaceAssure demo: native iOS (SwiftUI)

A SwiftUI app that loads the FaceAssure managed page in a `WKWebView` and shows the age range the backend receives.

1. Asks the [backend](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend) for a session (`POST /sessions`): it returns the page URL with a signed `?token=`.
2. Loads that URL in the web view.
3. Shows the page. The result goes to the webhook URL configured in the backend, not to the app, so there is nothing to poll.

The app never reads the result from the page itself.

## Requirements

- Xcode 15 or later, iOS 16+
- [XcodeGen](https://github.com/yonaskolb/XcodeGen): `brew install xcodegen`
- The [backend](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend) running (`npm install && npm start`)

## Run

```bash
xcodegen generate            # creates FaceAssureDemo.xcodeproj and Info.plist from project.yml
open FaceAssureDemo.xcodeproj
```

In Xcode, pick a simulator and press Run. The project is generated, so it is not committed. Run `xcodegen generate`
again after changing `project.yml`.

### On a physical device

- Select your team in Signing & Capabilities, and change the bundle identifier if it is taken.
- `localhost` is the phone itself, so give the app your Mac's address: Product > Scheme > Edit Scheme > Run >
  Arguments > Environment Variables, and add `FACEASSURE_BACKEND_URL` = `http://<your-mac-ip>:3000`. The backend prints
  its LAN address when it starts.
- Accept the local network prompt on first launch.

## Notes

- Camera: `NSCameraUsageDescription` is set in `project.yml`, and `FaceAssureWebView` answers the web view's capture
  request with `.grant` so the page can use the camera after the one-time system prompt.
- The backend is reached over plain HTTP, which `NSAllowsLocalNetworking` allows for `localhost` and local addresses.
  A backend on a public host needs HTTPS.
- The web view loads the token URL once and is never reloaded by SwiftUI updates, because the token is single-use.

## Code

| File | Role |
| --- | --- |
| `Config.swift` | Backend URL |
| `FaceAssureAPI.swift` | `POST /sessions` |
| `VerificationViewModel.swift` | The flow: create session, show page |
| `FaceAssureWebView.swift` | The `WKWebView` and the camera permission |
| `ContentView.swift` | UI |

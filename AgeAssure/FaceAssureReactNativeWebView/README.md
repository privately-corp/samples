# FaceAssure demo: React Native (iOS)

A React Native app that loads the FaceAssure managed page in a [`react-native-webview`](https://github.com/react-native-webview/react-native-webview)
and shows the age range the backend receives.

1. Asks the [backend](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend) for a session (`POST /sessions`): it returns the page URL with a signed `?token=`.
2. Loads that URL in the web view.
3. Shows the page. The result goes to the webhook URL configured in the backend, not to the app, so there is nothing to poll.

The app never reads the result from the page itself.

## Requirements

- Node 18+, Xcode, CocoaPods (see the [React Native environment setup](https://reactnative.dev/docs/environment-setup))
- The [backend](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend) running (`npm install && npm start`)

This project uses React Native 0.74.

## Run

```bash
npm install
cd ios && pod install && cd ..
npm run ios          # simulator
```

`npm run ios` starts Metro and launches the simulator. To use a physical device, or if the command picks the wrong
one, run `npm start` and run the app from `ios/FaceAssureDemo.xcworkspace` in Xcode. Always open the `.xcworkspace`, not
the `.xcodeproj`.

### On a physical device

- In Xcode, select your team in Signing & Capabilities for the `FaceAssureDemo` target, and change the bundle
  identifier if it is taken.
- The device and your Mac must be on the same network. The app takes the backend host from the Metro bundle URL
  (`src/config.ts`), so the Mac's address is used with no configuration. To use another backend, set
  `BACKEND_URL_OVERRIDE` in that file.
- Accept the local network prompt on first launch.

## Notes

- Camera: `NSCameraUsageDescription` is in `ios/FaceAssureDemo/Info.plist`, and the web view uses
  `mediaCapturePermissionGrantType="grant"` plus `allowsInlineMediaPlayback`.
- `originWhitelist` allows `about:`, `blob:` and `data:` in addition to `https:`. The page uses iframes
  (`about:srcdoc`) that must stay inside the web view, otherwise React Native tries to open them as external links and
  the captcha never loads.
- The backend is reached over plain HTTP, which `NSAllowsLocalNetworking` allows for `localhost` and local addresses.
  A backend on a public host needs HTTPS.

## Code

| File | Role |
| --- | --- |
| `App.tsx` | UI and the web view |
| `src/useVerification.ts` | The flow: create session, show page |
| `src/api.ts` | `POST /sessions` |
| `src/config.ts` | Backend URL |

```bash
npm test             # API client tests
npx tsc --noEmit     # type check
npm run lint
```

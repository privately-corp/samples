# FaceAssure integration demos

Small apps that embed the FaceAssure fully-managed on-browser age check. They all work the same way on different
platforms:

| Folder | Platform |
| --- | --- |
| [`FaceAssureSimpleBackend`](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend) | Local backend that signs the JWT with your private key. For demos only, do not deploy |
| [`FaceAssureIosWebView`](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureIosWebView) | Native iOS, SwiftUI and `WKWebView` |
| [`FaceAssureReactNativeWebView`](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureReactNativeWebView) | React Native on iOS, `react-native-webview` |
| [`FaceAssureElectron`](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureElectron) | Electron, `<iframe>` |
| [`FaceAssureRustMacOS`](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureRustMacOS) | Rust on macOS, `wry` / `tao` (WKWebView) |

## How it works

The demos use the integration mode of the page: the page is loaded with a JWT, signed with your private key, in the URL
(`?token=`). The apps never see the private key, so they ask the local backend to sign the token.

```
App --POST /sessions--------> Backend (local): signs the JWT with the private key
App <-- { url: <page>?token=<JWT> }
App loads url in a web view or iframe --> FaceAssure page --> Privately
Privately fetches your public key from `iss`, verifies the JWT, runs the check
Privately --POST <rdr>?token=<response JWT>--> webhookUrl (e.g. webhook.site)
```

Privately sends the result to the webhook URL in the token (`rdr`). The backend and the apps don't receive it, so the apps
show the page and don't wait for a result. You read the age range at the webhook.

## Quick start

1. Start the backend, which every demo needs:

   ```bash
   cd FaceAssureSimpleBackend
   npm install
   npm start
   ```

2. Run one of the demos, following its README: [iOS](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureIosWebView/README.md),
   [React Native](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureReactNativeWebView/README.md),
   [Electron](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureElectron/README.md) or
   [Rust](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureRustMacOS/README.md). They use
   `http://localhost:3000` by default.

For a real check, Privately has to be able to fetch your public key from `iss` and deliver the result to `rdr`. Both are
set up on your side. See [Setting up Privately](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend/README.md#setting-up-privately)
in the backend README.

## Notes

- This is a demo setup. The backend signs tokens for anyone who can reach it, keeps sessions in memory and logs every
  token. Do not deploy it.
- Keep your private key (`FaceAssureSimpleBackend/keys/`) and `FaceAssureSimpleBackend/config.json` out of version control. They are
  git-ignored.

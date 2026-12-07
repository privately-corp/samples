# FaceAssureSimpleBackend

A small local server that signs the FaceAssure request JWT with your private key. The demo apps call it to get the
page URL to load.

**This is a demonstrator for running on your own machine. Do not deploy it.** It has no authentication, keeps sessions in
memory, logs every token it signs and accepts requests from any origin. Anyone who can reach `POST /sessions` gets a
token signed with your key.

The point of the backend is to keep the private key off the apps. A production integration signs the JWT on your own
server, which is what this code shows.

## What it does

```
App --POST /sessions--------> Backend (this machine): signs the JWT with the private key
App <-- { url: <page>?token=<JWT> }
App loads url in a web view or iframe --> FaceAssure page --> Privately
Privately fetches your public key from `iss`, verifies the JWT, runs the check
Privately --POST <rdr>?token=<response JWT>--> webhookUrl (e.g. webhook.site)
```

- The backend never receives the result. Privately sends it to `webhookUrl` (`rdr`), and you read it there.
- The apps don't poll for it. They show the page and say that the result goes to the webhook.

## Run it

Requires Node 18+.

```bash
npm install
npm start          # http://localhost:3000
npm test
```

With no configuration it generates an RS256 key pair in `keys/` on first start. The apps use `http://localhost:3000`.

## Setting up Privately

Privately needs two things, and both are configured on your side, not on this machine:

1. **Your public key at a public URL (`iss`).** The key pair is in `keys/` (`public.pem` next to `private.pem`). Upload
   the public key to an endpoint Privately can fetch, such as a static file host, GitHub, or a CDN, and set `iss` in
   `config.json` to that URL. Privately must know and trust that key, and the format must be the one agreed with
   Privately. The staging config uses a PEM file hosted on GitHub.
2. **A webhook (`rdr`).** Set `webhookUrl` to the endpoint that receives the result: webhook.site for demos, or your
   own public endpoint. If you leave it unset, the backend points at its own `/webhook`, which Privately cannot reach
   from your machine, so the result is lost.

Keep the private key on this machine. Never copy it into the apps.

## Configuration

Copy [`config.example.json`](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend/config.example.json)
to `config.json` (git-ignored) and fill it in. Every key is optional. Environment variables override the file, and
[`.env.example`](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend/.env.example) lists them.
Restart the server after changing either.

| Key | Meaning |
| --- | --- |
| `privateKeyPath` / `privateKey` | RS256 private key that signs the JWT. Generated in `keys/` if missing |
| `iss` | Public URL of your public key, the one Privately fetches. Set this for real checks |
| `webhookUrl` | Where Privately delivers the result (`rdr`). Set this for real checks |
| `kid`, `sub` | Key id (JWT header) and subject |
| `faceAssureBaseUrl`, `faceAssureVersion` | Page to load and the `ver` claim. The default host reads `?token=` and opens the version named by `ver` |
| `age`, `confidence`, `showInstructions` | Defaults for the `age`, `cfd` and `shi` claims |
| `signingProfile` | `default`, or `staging` (see below) |
| `sessionId`, `sessionToken` | Needed by the `staging` profile |
| `port`, `tokenTtlSeconds` | Port and token lifetime |

`POST /sessions` also accepts `age`, `cfd`, `shi`, `sub`, `thm` and `tmt` in its JSON body to override the defaults for one
session.

## Endpoints

| Endpoint | Purpose |
| --- | --- |
| `POST /sessions` | Signs a token and returns `{ sessionId, url, mode, expiresAt }`. `url` is the page to load |
| `GET /.well-known/jwks.json` | The public key in JWK form, for checking the signature locally. It is not the `iss` endpoint: upload the key yourself |
| `GET /health` | Liveness check |

The code also has a `/webhook` route that verifies and stores a result. It only works if Privately can reach this machine,
which is not how this demo is meant to run, and nothing reads what it stores.

## Signing profiles

`default` signs the claims documented in [`src/tokens.js`](https://github.com/privately-corp/samples/tree/main/AgeAssure/FaceAssureSimpleBackend/src/tokens.js)
and loads `?token=`. `staging` is a variant for Privately's staging page. It needs `sessionId` and `sessionToken`, adds a
`session_token` claim and omits the `kid` header. Against the default host the token stays in `?token=`. A direct link to
a versioned `index-*.html` page puts it in the hash route instead.

## Layout

| File | Role |
| --- | --- |
| `src/tokens.js` | JWT claims, signing and page URLs. Start here |
| `src/app.js` | Routes |
| `src/config.js` | Reads `config.json` and environment variables |
| `src/keys.js`, `scripts/gen-keys.js` | Key generation |
| `src/server.js` | Entry point |
| `src/store.js` | In-memory sessions |

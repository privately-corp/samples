const express = require('express');
const jwt = require('jsonwebtoken');
const { SessionStore } = require('./store');
const { signRequestToken, buildJwtUrl, buildSessionUrl, buildJwks } = require('./tokens');

/**
 * Creates the Express app.
 * `deps.fetchPrivatelyPublicKey` can be injected for tests.
 */
function createApp(config, deps = {}) {
  const app = express();
  const store = deps.store || new SessionStore();

  let cachedPrivatelyKey = null;
  const fetchPrivatelyPublicKey =
    deps.fetchPrivatelyPublicKey ||
    (async () => {
      if (cachedPrivatelyKey) return cachedPrivatelyKey;
      const res = await fetch(config.privatelyPublicKeyUrl);
      if (!res.ok) throw new Error(`Failed to fetch Privately public key: HTTP ${res.status}`);
      cachedPrivatelyKey = await res.text();
      return cachedPrivatelyKey;
    });

  // Permissive CORS: the Electron renderer / RN / web clients call this backend directly.
  app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(express.text({ type: ['text/*', 'application/jwt'], limit: '1mb' }));

  app.get('/health', (req, res) => res.json({ ok: true }));

  // `iss` points here: this is where Privately fetches our public key.
  app.get('/.well-known/jwks.json', (req, res) => res.json(buildJwks(config)));

  // Creates a session and returns the URL to load in the WebView/iframe.
  //  - mode "jwt": signs the request JWT (?token=...). The result is delivered to the webhook.
  //  - mode "session": demo mode, ?session_id=...&session_password=... (no token, no webhook).
  app.post('/sessions', (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};

      if (config.mode === 'session') {
        const { url, transactionId } = buildSessionUrl(config, {
          shi: typeof body.shi === 'boolean' ? body.shi : undefined,
        });
        console.log(`[sessions] created demo-mode session ${transactionId}`);
        return res.status(201).json({ sessionId: transactionId, url, mode: 'session' });
      }

      const { token, jti, claims } = signRequestToken(config, {
        age: body.age !== undefined ? Number(body.age) : undefined,
        cfd: body.cfd !== undefined ? Number(body.cfd) : undefined,
        shi: typeof body.shi === 'boolean' ? body.shi : undefined,
        sub: typeof body.sub === 'string' ? body.sub : undefined,
        thm: body.thm && typeof body.thm === 'object' ? body.thm : undefined,
        tmt: body.tmt !== undefined ? Number(body.tmt) : undefined,
      });
      store.create(jti);
      const url = buildJwtUrl(config, token);
      console.log(`[sessions] created ${jti} (age=${claims.age}, cfd=${claims.cfd}, rdr=${claims.rdr})`);
      // Full token + claims, for debugging (e.g. "Access expired" on the page). Shows exp/nbf/iat in unix seconds.
      console.log(`[sessions] url: ${url}`);
      console.log(`[sessions] token: ${token}`);
      console.log(`[sessions] claims: ${JSON.stringify(claims, null, 2)}`);
      console.log(`[sessions] server time (unix): ${Math.floor(Date.now() / 1000)}`);
      res.status(201).json({ sessionId: jti, url, mode: 'jwt', expiresAt: claims.exp });
    } catch (err) {
      console.error('[sessions] failed:', err);
      res.status(500).json({ error: err.message });
    }
  });

  // Webhook: Privately POSTs the response token here (rtb=callback), as `rdr?token=<jwt>`.
  app.post('/webhook', async (req, res) => {
    const token =
      req.query.token ||
      (req.body && typeof req.body === 'object' ? req.body.token : undefined) ||
      (typeof req.body === 'string' ? req.body : undefined);

    if (!token || typeof token !== 'string') {
      return res.status(400).json({ error: 'missing token' });
    }

    let claims;
    let verified = false;
    try {
      const publicKey = await fetchPrivatelyPublicKey();
      claims = jwt.verify(token, publicKey, { algorithms: ['RS256'], ignoreExpiration: false });
      verified = true;
    } catch (err) {
      console.warn(`[webhook] could not verify response token: ${err.message}`);
      if (config.strictWebhookVerification) {
        return res.status(401).json({ error: 'token verification failed' });
      }
      claims = jwt.decode(token);
    }

    if (!claims || typeof claims !== 'object') {
      return res.status(400).json({ error: 'malformed token' });
    }

    const session = claims.jti ? store.get(claims.jti) : null;
    if (!session) {
      console.warn(`[webhook] unknown jti ${claims.jti}`);
      return res.status(404).json({ error: 'unknown transaction' });
    }
    if (session.status === 'complete') {
      return res.json({ ok: true, duplicate: true });
    }

    const rlt = claims.rlt;
    const interval = rlt && typeof rlt === 'object' ? rlt : {};
    store.complete(claims.jti, {
      verified,
      rlt,
      rsn: claims.rsn,
      ufi: claims.ufi || [],
      minAge: interval.minAge,
      maxAge: interval.maxAge,
      score: interval.score,
      gate: interval.gate,
      age: claims.age,
      liv: claims.liv,
      token,
    });
    console.log(`[webhook] ${claims.jti} complete rsn=${claims.rsn} verified=${verified}`);
    res.json({ ok: true });
  });

  return app;
}

module.exports = { createApp };

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { loadConfig } = require('../src/config');
const { createApp } = require('../src/app');
const { SessionStore } = require('../src/store');

// Never pick up a developer's real backend/config.json in tests.
const NO_FILE = { CONFIG_FILE: '/nonexistent/config.json' };

function keypair() {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

async function withServer(config, deps, fn) {
  const app = createApp(config, deps);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    server.close();
  }
}

test('session -> JWKS verifies token -> webhook stores the result', async () => {
  const mine = keypair();
  const privately = keypair();
  const store = new SessionStore();
  const config = loadConfig(NO_FILE, {
    privateKeyPem: mine.privateKey,
    publicBaseUrl: 'https://demo.example.com',
    jwksUrl: 'https://demo.example.com/.well-known/jwks.json',
    webhookUrl: 'https://demo.example.com/webhook',
  });

  await withServer(config, { store, fetchPrivatelyPublicKey: async () => privately.publicKey }, async (base) => {
    const created = await (await fetch(`${base}/sessions`, { method: 'POST' })).json();
    assert.ok(created.sessionId);
    assert.strictEqual(created.resultMode, undefined);
    assert.ok(created.url.startsWith('https://d3uzgdvqm1omdf.cloudfront.net/?token='));

    // Token verifies against the published JWKS
    const token = decodeURIComponent(created.url.split('?token=')[1]);
    const jwks = await (await fetch(`${base}/.well-known/jwks.json`)).json();
    const publicKey = crypto.createPublicKey({ key: jwks.keys[0], format: 'jwk' });
    const claims = jwt.verify(token, publicKey, { algorithms: ['RS256'] });
    assert.strictEqual(claims.jti, created.sessionId);
    assert.strictEqual(claims.rtb, 'callback');
    assert.strictEqual(claims.rtf, 'interval');
    assert.strictEqual(claims.rdr, 'https://demo.example.com/webhook');
    assert.strictEqual(claims.iss, 'https://demo.example.com/.well-known/jwks.json');
    assert.strictEqual(jwt.decode(token, { complete: true }).header.kid, config.kid);

    // Pending before the webhook
    assert.strictEqual(store.get(created.sessionId).status, 'pending');

    // Unknown jti is rejected
    const bogus = jwt.sign({ jti: 'nope', rlt: true }, privately.privateKey, { algorithm: 'RS256' });
    const rejected = await fetch(`${base}/webhook?token=${bogus}`, { method: 'POST' });
    assert.strictEqual(rejected.status, 404);

    // Simulate Privately's callback
    const response = jwt.sign(
      { jti: created.sessionId, rsn: 'AGE_CHECK_COMPLETE', rlt: { minAge: 30.1, maxAge: 36.4, score: 1, gate: 25 }, ufi: [] },
      privately.privateKey,
      { algorithm: 'RS256', expiresIn: 600 }
    );
    const hook = await fetch(`${base}/webhook?token=${encodeURIComponent(response)}`, { method: 'POST' });
    assert.strictEqual(hook.status, 200);

    const stored = store.get(created.sessionId);
    assert.strictEqual(stored.status, 'complete');
    const result = stored.result;
    assert.strictEqual(result.verified, true);
    assert.strictEqual(result.minAge, 30.1);
    assert.strictEqual(result.gate, 25);
    assert.strictEqual(result.rsn, 'AGE_CHECK_COMPLETE');

    // The apps cannot poll for results any more
    assert.strictEqual((await fetch(`${base}/sessions/${created.sessionId}/result`)).status, 404);
  });
});

test('ensurePrivateKey generates a key when none is configured (zero-config start)', () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const { ensurePrivateKey } = require('../src/keys');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-keys-'));
  const privateKeyPath = path.join(dir, 'nested', 'private.pem');
  const config = ensurePrivateKey(loadConfig(NO_FILE, { privateKeyPem: null, privateKeyPath }));
  assert.ok(config.privateKeyPem.includes('BEGIN PRIVATE KEY'));
  assert.ok(fs.existsSync(privateKeyPath));
  assert.ok(fs.existsSync(path.join(dir, 'nested', 'public.pem')));

  // An already-configured key is left untouched
  assert.strictEqual(ensurePrivateKey(config), config);
  fs.rmSync(dir, { recursive: true });
});

test('unverifiable webhook token is accepted in demo mode and rejected in strict mode', async () => {
  const mine = keypair();
  const privately = keypair();
  const other = keypair();
  for (const strict of [false, true]) {
    const config = loadConfig(NO_FILE, { privateKeyPem: mine.privateKey, strictWebhookVerification: strict });
    const store = new SessionStore();
    await withServer(config, { store, fetchPrivatelyPublicKey: async () => privately.publicKey }, async (base) => {
      const created = await (await fetch(`${base}/sessions`, { method: 'POST' })).json();
      const forged = jwt.sign({ jti: created.sessionId, rlt: true }, other.privateKey, { algorithm: 'RS256' });
      const res = await fetch(`${base}/webhook?token=${forged}`, { method: 'POST' });
      assert.strictEqual(res.status, strict ? 401 : 200);
      const stored = store.get(created.sessionId);
      assert.strictEqual(stored.status, strict ? 'pending' : 'complete');
      if (!strict) assert.strictEqual(stored.result.verified, false);
    });
  }
});

test('config file: external webhook becomes rdr', async () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const mine = keypair();

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-cfg-'));
  fs.writeFileSync(path.join(dir, 'my-key.pem'), mine.privateKey);
  fs.writeFileSync(
    path.join(dir, 'config.json'),
    JSON.stringify({
      privateKeyPath: './my-key.pem', // relative to the config file
      kid: 'my-kid',
      iss: 'https://issuer.example.com/jwks.json',
      sub: 'my-subject',
      webhookUrl: 'https://webhook.site/abc',
      age: 21,
    })
  );

  const config = loadConfig({ CONFIG_FILE: path.join(dir, 'config.json') });
  assert.strictEqual(config.mode, 'jwt');
  assert.strictEqual(config.externalWebhook, true);

  await withServer(config, {}, async (base) => {
    const created = await (await fetch(`${base}/sessions`, { method: 'POST' })).json();
    assert.strictEqual(created.mode, 'jwt');
    const token = decodeURIComponent(created.url.split('?token=')[1]);
    const decoded = jwt.decode(token, { complete: true });
    assert.strictEqual(decoded.header.kid, 'my-kid');
    assert.strictEqual(decoded.payload.iss, 'https://issuer.example.com/jwks.json');
    assert.strictEqual(decoded.payload.sub, 'my-subject');
    assert.strictEqual(decoded.payload.rdr, 'https://webhook.site/abc');
    assert.strictEqual(decoded.payload.age, 21);
    // signed with the key from the config file
    assert.ok(jwt.verify(token, mine.publicKey, { algorithms: ['RS256'] }));
  });
  fs.rmSync(dir, { recursive: true });
});

test('config file: environment variables override the file', () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-cfg-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ webhookUrl: 'https://from-file', age: 21 }));
  const config = loadConfig({ CONFIG_FILE: path.join(dir, 'config.json'), WEBHOOK_URL: 'https://from-env' });
  assert.strictEqual(config.webhookUrl, 'https://from-env');
  assert.strictEqual(config.defaultAge, 21);
  fs.rmSync(dir, { recursive: true });
});

test('session mode: URL carries session_id/session_password and no token', async () => {
  const config = loadConfig(NO_FILE, {
    mode: 'session',
    sessionId: 'my-id',
    sessionPassword: 'p@ss word',
  });
  await withServer(config, {}, async (base) => {
    const created = await (await fetch(`${base}/sessions`, { method: 'POST' })).json();
    assert.strictEqual(created.mode, 'session');
    const url = new URL(created.url);
    assert.strictEqual(url.origin + url.pathname, 'https://d3uzgdvqm1omdf.cloudfront.net/');
    assert.strictEqual(url.searchParams.get('session_id'), 'my-id');
    assert.strictEqual(url.searchParams.get('session_password'), 'p@ss word');
    assert.ok(url.searchParams.get('transaction_id'));
    assert.strictEqual(url.searchParams.get('token'), null);
  });
});

test('session mode without credentials fails with a clear error', async () => {
  const config = loadConfig(NO_FILE, { mode: 'session', sessionId: '', sessionPassword: '' });
  await withServer(config, {}, async (base) => {
    const res = await fetch(`${base}/sessions`, { method: 'POST' });
    assert.strictEqual(res.status, 500);
    assert.match((await res.json()).error, /sessionId/);
  });
});

test('invalid mode is rejected', () => {
  assert.throws(() => loadConfig({ ...NO_FILE, FACEASSURE_MODE: 'nope' }), /Invalid mode/);
});

test('staging profile token carries shi (show instructions), true by default and overridable', () => {
  const { signRequestToken, buildJwtUrl } = require('../src/tokens');
  const mine = keypair();
  const base = {
    privateKeyPem: mine.privateKey,
    signingProfile: 'staging',
    sessionToken: 'session-token',
    sessionId: 'session-id',
  };
  const config = loadConfig(NO_FILE, base);
  const signed = signRequestToken(config);
  assert.strictEqual(signed.claims.shi, true);
  assert.ok(buildJwtUrl(config, signed.token).startsWith('https://d3uzgdvqm1omdf.cloudfront.net/?token='));
  const versioned = loadConfig(NO_FILE, { ...base, faceAssureBaseUrl: 'https://example.com/index-v1.html' });
  assert.ok(buildJwtUrl(versioned, signed.token).startsWith('https://example.com/index-v1.html#/?token='));
  assert.strictEqual(signRequestToken(config, { shi: false }).claims.shi, false);
  assert.strictEqual(signRequestToken(loadConfig(NO_FILE, { ...base, defaultShowInstructions: false })).claims.shi, false);
});

const crypto = require('crypto');
const jwt = require('jsonwebtoken');

/** Hex ID (32 random bytes), used as the transaction ID (`jti`). */
function randomHexId() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Builds and signs the request JWT (integration mode), RS256 with the private key in the config.
 * The FaceAssure page receives it as `?token=` and Privately verifies it with the public key found at `iss`.
 *
 * Claims:
 *   iss  URL of the public key (JWKS or PEM) Privately uses to verify the signature. Must be public.
 *   sub  subject of the request (your user or application)
 *   aud  always https://api.privately.swiss
 *   exp, nbf, iat  validity window, in unix seconds
 *   jti  unique transaction ID. Privately echoes it in the response token, which is how a webhook call
 *        is matched to the session created here
 *   ver  version of the FaceAssure page that will load the token
 *   rdr  where to send the result (here: the webhook URL)
 *   rtb  how to return it: "callback" = POST the response JWT to `rdr?token=...`
 *   rtf  result format: "interval" = age range (minAge, maxAge, score, gate); "query" = pass/fail boolean
 *   age  age to check against;  cfd  required confidence (0-1);  liv  require liveness
 *   shi  show the instructions screen before the check (it also lets the user pick a camera)
 */
function signRequestToken(config, options = {}) {
  if (!config.privateKeyPem) {
    throw new Error('No private key configured. Run `npm run gen-keys` or set PRIVATE_KEY_PATH / PRIVATE_KEY.');
  }

  const now = Math.floor(Date.now() / 1000);
  const jti = options.jti || randomHexId();

  if (config.signingProfile === 'staging') {
    // Variant for Privately's staging page: no `kid` header, a `session_token` claim and no `vid`.
    if (!config.sessionToken) {
      throw new Error('signingProfile "staging" requires "sessionToken" in config.json.');
    }
    const claims = {
      iss: config.jwksUrl,
      sub: config.sessionId,
      session_token: config.sessionToken,
      aud: config.audience,
      exp: now + config.tokenTtlSeconds,
      nbf: now,
      iat: now - 2,
      jti,
      rdr: config.webhookUrl,
      rtb: 'callback',
      rtf: 'interval',
      age: options.age ?? config.defaultAge,
      cfd: options.cfd ?? config.defaultConfidence,
      liv: true,
      ver: config.faceAssureVersion,
      shi: options.shi ?? config.defaultShowInstructions,
    };
    const token = jwt.sign(claims, config.privateKeyPem, { algorithm: 'RS256' });
    return { token, jti, claims };
  }
  const claims = {
    iss: config.jwksUrl,
    sub: options.sub || config.subject,
    aud: config.audience,
    exp: now + config.tokenTtlSeconds,
    nbf: now,
    iat: now - 2,
    jti,
    vid: options.vid || jti.slice(0, 16),
    ver: config.faceAssureVersion,
    rdr: config.webhookUrl,
    age: options.age ?? config.defaultAge,
    cfd: options.cfd ?? config.defaultConfidence,
    rtf: 'interval',
    rtb: 'callback',
    shi: options.shi ?? config.defaultShowInstructions,
  };
  if (options.thm) claims.thm = options.thm;
  if (options.tmt) claims.tmt = options.tmt;

  // `kid` selects the matching key when `iss` serves a JWKS with several keys.
  const token = jwt.sign(claims, config.privateKeyPem, {
    algorithm: 'RS256',
    keyid: config.kid,
  });
  return { token, jti, claims };
}

/**
 * Full page URL for a signed token.
 *
 * The host root (https://d3uzgdvqm1omdf.cloudfront.net/) is a version launcher: it reads `?token=`,
 * takes the page version from the `ver` claim and redirects to `index-<ver>.html#/?token=`.
 * A link straight to one of those versioned pages has to carry the token in the hash instead,
 * because that build does not read the query string.
 */
function buildJwtUrl(config, token) {
  const base = config.faceAssureBaseUrl.split('#')[0];
  const encoded = encodeURIComponent(token);
  const isVersionedPage = /\.html?$/i.test(base.split(/[?#]/)[0]);
  if (config.signingProfile === 'staging' && isVersionedPage) {
    return `${base}#/?token=${encoded}`;
  }
  return `${base}?token=${encoded}`;
}

/**
 * Demo mode URL: the page authenticates with a session id/password pair from the URL instead of a JWT.
 * No token means no `rtb=callback`: the result is only reported to the embedding page via postMessage.
 */
function buildSessionUrl(config, options = {}) {
  if (!config.sessionId || !config.sessionPassword) {
    throw new Error('Session mode requires "sessionId" and "sessionPassword" in config.json.');
  }
  const transactionId = options.transactionId || `demo_${randomHexId().slice(0, 32)}`;
  const params = new URLSearchParams({
    session_id: config.sessionId,
    session_password: config.sessionPassword,
    transaction_id: transactionId,
    shi: String(options.shi ?? config.defaultShowInstructions),
  });
  if (config.stillMode) params.set('stillMode', 'true');
  return { url: `${config.faceAssureBaseUrl}?${params.toString()}`, transactionId };
}

/** Public JWKS for the signing key (what `iss` points to). */
function buildJwks(config) {
  if (!config.privateKeyPem) return { keys: [] };
  const publicKey = crypto.createPublicKey(crypto.createPrivateKey(config.privateKeyPem));
  const jwk = publicKey.export({ format: 'jwk' });
  return { keys: [{ ...jwk, kid: config.kid, use: 'sig', alg: 'RS256' }] };
}

module.exports = { randomHexId, signRequestToken, buildJwtUrl, buildSessionUrl, buildJwks };

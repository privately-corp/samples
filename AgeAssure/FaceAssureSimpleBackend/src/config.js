const fs = require('fs');
const path = require('path');

const BACKEND_DIR = path.join(__dirname, '..');
const DEFAULT_CONFIG_FILE = path.join(BACKEND_DIR, 'config.json');

function bool(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
}

function stripTrailingSlash(url) {
  return url.replace(/\/+$/, '');
}

/**
 * Reads the optional JSON config file (backend/config.json, or the file named by CONFIG_FILE).
 * Returns { values, dir } where `dir` is used to resolve relative paths inside the file.
 */
function readConfigFile(env) {
  const file = path.resolve(env.CONFIG_FILE || DEFAULT_CONFIG_FILE);
  if (!fs.existsSync(file)) return { values: {}, dir: path.dirname(file), file: null };
  try {
    return { values: JSON.parse(fs.readFileSync(file, 'utf8')), dir: path.dirname(file), file };
  } catch (err) {
    throw new Error(`Could not parse config file ${file}: ${err.message}`);
  }
}

/**
 * Builds the runtime configuration. Precedence: environment variable > config file > default.
 * Everything can be overridden via the `overrides` argument (used by tests).
 *
 * Config file keys (all optional, see config.example.json):
 *   mode                  "jwt" (default) or "session"
 *   privateKeyPath        path to the PEM private key (relative to the config file), or `privateKey` inline PEM
 *   kid, iss, sub         JWT header key id, issuer (URL of your JWKS/public key) and subject
 *   webhookUrl            where Privately sends the result (JWT `rdr`). If unset, this backend's /webhook is used
 *   sessionId, sessionPassword   demo-mode credentials (mode "session")
 *   faceAssureBaseUrl, faceAssureVersion, age, confidence, showInstructions, stillMode, tokenTtlSeconds,
 *   publicBaseUrl, port, strictWebhookVerification
 */
function loadConfig(env = process.env, overrides = {}) {
  const { values: file, dir, file: configFile } = readConfigFile(env);
  const pick = (envName, fileKey, fallback) => {
    if (envName && env[envName] !== undefined && env[envName] !== '') return env[envName];
    if (fileKey && file[fileKey] !== undefined && file[fileKey] !== '') return file[fileKey];
    return fallback;
  };

  const port = Number(pick('PORT', 'port', 3000));
  const publicBaseUrl = stripTrailingSlash(pick('PUBLIC_BASE_URL', 'publicBaseUrl', `http://localhost:${port}`));

  const mode = String(pick('FACEASSURE_MODE', 'mode', 'jwt')).toLowerCase();
  if (!['jwt', 'session'].includes(mode)) {
    throw new Error(`Invalid mode "${mode}" (expected "jwt" or "session")`);
  }

  const privateKeyPath = path.resolve(
    env.PRIVATE_KEY_PATH ||
      (file.privateKeyPath ? path.resolve(dir, file.privateKeyPath) : path.join(BACKEND_DIR, 'keys', 'private.pem'))
  );
  let privateKeyPem = env.PRIVATE_KEY || file.privateKey || null; // inline PEM (e.g. hosted env vars)
  if (privateKeyPem) privateKeyPem = privateKeyPem.replace(/\\n/g, '\n');
  if (!privateKeyPem && fs.existsSync(privateKeyPath)) {
    privateKeyPem = fs.readFileSync(privateKeyPath, 'utf8');
  }

  let faceAssureBaseUrl = pick('FACEASSURE_BASE_URL', 'faceAssureBaseUrl', 'https://d3uzgdvqm1omdf.cloudfront.net/');
  // Add a trailing slash to bare origins but keep explicit files (index-v1.10.34.html).
  if (!faceAssureBaseUrl.endsWith('/') && !/\.html?$/i.test(faceAssureBaseUrl.split(/[?#]/)[0])) {
    faceAssureBaseUrl += '/';
  }

  // Where Privately delivers the result (rtb=callback). Without an explicit URL the token points at this
  // backend's own /webhook, which Privately cannot reach when it runs locally.
  const externalWebhookUrl = pick('WEBHOOK_URL', 'webhookUrl', null);

  return {
    port,
    mode,
    configFile,
    publicBaseUrl,
    jwksUrl: pick('ISS', 'iss', `${publicBaseUrl}/.well-known/jwks.json`),
    issIsExplicit: Boolean(pick('ISS', 'iss', null)),
    subject: pick('SUB', 'sub', 'faceassure-samples-demo'),
    webhookUrl: externalWebhookUrl || `${publicBaseUrl}/webhook`,
    externalWebhook: Boolean(externalWebhookUrl),
    sessionId: pick('SESSION_ID', 'sessionId', null),
    sessionPassword: pick('SESSION_PASSWORD', 'sessionPassword', null),
    sessionToken: pick('SESSION_TOKEN', 'sessionToken', null),
    signingProfile: validateProfile(pick('SIGNING_PROFILE', 'signingProfile', 'default')),
    faceAssureBaseUrl,
    faceAssureVersion: pick('FACEASSURE_VERSION', 'faceAssureVersion', 'v1.10.32'),
    audience: 'https://api.privately.swiss',
    kid: pick('KID', 'kid', 'faceassure-demo-key'),
    privateKeyPath,
    privateKeyPem,
    defaultAge: Number(pick('DEFAULT_AGE', 'age', 18)),
    defaultConfidence: Number(pick('DEFAULT_CONFIDENCE', 'confidence', 0.9)),
    defaultShowInstructions: bool(pick('DEFAULT_SHOW_INSTRUCTIONS', 'showInstructions', true), true),
    stillMode: bool(pick('STILL_MODE', 'stillMode', false), false),
    tokenTtlSeconds: Number(pick('TOKEN_TTL_SECONDS', 'tokenTtlSeconds', 600)),
    privatelyPublicKeyUrl:
      env.PRIVATELY_PUBLIC_KEY_URL ||
      'https://cdn.jsdelivr.net/gh/privately-corp/privately-public-keys@latest/general/faceassure_public_rsa256.pem',
    strictWebhookVerification: bool(pick('STRICT_WEBHOOK_VERIFICATION', 'strictWebhookVerification', false), false),
    ...overrides,
  };
}

function validateProfile(profile) {
  const value = String(profile).toLowerCase();
  if (!['default', 'staging'].includes(value)) {
    throw new Error(`Invalid signingProfile "${profile}" (expected "default" or "staging")`);
  }
  return value;
}

module.exports = { loadConfig };

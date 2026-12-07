const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function generateKeyPair() {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

/**
 * Makes sure a signing key exists so that `npm start` works with zero configuration.
 * If no key is configured, generates an RS256 keypair at `config.privateKeyPath` (private.pem + public.pem).
 * Returns the (possibly new) config.
 */
function ensurePrivateKey(config) {
  if (config.privateKeyPem) return config;

  const { publicKey, privateKey } = generateKeyPair();
  fs.mkdirSync(path.dirname(config.privateKeyPath), { recursive: true });
  fs.writeFileSync(config.privateKeyPath, privateKey, { mode: 0o600 });
  fs.writeFileSync(path.join(path.dirname(config.privateKeyPath), 'public.pem'), publicKey);
  console.log(`Generated a new signing key at ${config.privateKeyPath}`);
  return { ...config, privateKeyPem: privateKey };
}

module.exports = { generateKeyPair, ensurePrivateKey };

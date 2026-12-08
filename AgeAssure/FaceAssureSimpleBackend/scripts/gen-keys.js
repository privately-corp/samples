// Generates an RS256 keypair into ./keys (private.pem / public.pem).
// Optional: `npm start` generates one automatically if none exists.
const fs = require('fs');
const path = require('path');
const { generateKeyPair } = require('../src/keys');

const dir = path.join(__dirname, '..', 'keys');
fs.mkdirSync(dir, { recursive: true });

const privPath = path.join(dir, 'private.pem');
if (fs.existsSync(privPath) && !process.argv.includes('--force')) {
  console.error(`${privPath} already exists. Use --force to overwrite.`);
  process.exit(1);
}

const { publicKey, privateKey } = generateKeyPair();
fs.writeFileSync(privPath, privateKey, { mode: 0o600 });
fs.writeFileSync(path.join(dir, 'public.pem'), publicKey);
console.log(`Wrote ${privPath} and public.pem`);

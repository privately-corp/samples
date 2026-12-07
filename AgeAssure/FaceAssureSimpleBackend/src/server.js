require('dotenv').config();
const os = require('os');
const { loadConfig } = require('./config');
const { createApp } = require('./app');
const { ensurePrivateKey } = require('./keys');

let config = loadConfig();
// Session (demo) mode does not sign anything, so it needs no key.
if (config.mode === 'jwt') config = ensurePrivateKey(config);
const app = createApp(config);

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

const isLocal = (url) => /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url);

app.listen(config.port, () => {
  console.log(`FaceAssure samples backend listening on :${config.port}`);
  console.log(`  config file  : ${config.configFile || '(none, using defaults / environment)'}`);
  console.log(`  mode         : ${config.mode}`);
  console.log(`  local        : http://localhost:${config.port}   (simulators, Electron)`);
  for (const ip of lanAddresses()) {
    console.log(`  on your LAN  : http://${ip}:${config.port}   (physical devices)`);
  }
  console.log(`  page         : ${config.faceAssureBaseUrl}`);

  if (config.mode === 'session') {
    console.log(`  credentials  : session_id=${config.sessionId ? 'set' : 'MISSING'} session_password=${config.sessionPassword ? 'set' : 'MISSING'}`);
    console.log('  result       : reported to the embedding page via postMessage only (no webhook in demo mode)');
    return;
  }

  console.log(`  iss          : ${config.jwksUrl}${config.issIsExplicit ? '   (from config)' : ''}`);
  console.log(`  result (rdr) : ${config.webhookUrl}`);
  if (isLocal(config.webhookUrl)) {
    console.log('');
    console.log('NOTE: Privately cannot reach localhost, so it cannot deliver the result (rdr). Set "webhookUrl" in');
    console.log('      config.json to a public endpoint, for example a webhook.site URL.');
  }
  if (isLocal(config.jwksUrl)) {
    console.log('');
    console.log('NOTE: the public key URL (iss) is localhost, which Privately cannot reach. Upload your public key');
    console.log('      somewhere public and set "iss" in config.json to that URL.');
  }
});

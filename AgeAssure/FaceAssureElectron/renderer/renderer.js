const sections = ['idle', 'creating', 'verifying', 'failed'];
const $ = (id) => document.getElementById(id);

// Incremented on every start/reset so a slow response from an abandoned attempt is ignored.
let runId = 0;

function show(name) {
  for (const section of sections) $(section).classList.toggle('hidden', section !== name);
}

function reset() {
  runId++;
  $('frame').removeAttribute('src');
  show('idle');
}

async function start() {
  const id = ++runId;
  show('creating');
  try {
    const session = await window.faceAssure.createSession({ age: 18 });
    if (id !== runId) return;
    $('frame').src = session.url;
    show('verifying');
  } catch (err) {
    if (id !== runId) return;
    $('error-message').textContent = err.message || String(err);
    show('failed');
  }
}

$('start').addEventListener('click', start);
$('retry').addEventListener('click', start);
$('close').addEventListener('click', reset);

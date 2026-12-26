import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const base = 'http://127.0.0.1:39841';
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '39841'], {
  env: { ...process.env, PYTHON_BIN: 'media-desk-test-missing-python' }, stdio: 'ignore', windowsHide: true
});
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(base)).ok) { ready = true; break; } } catch {}
    await delay(500);
  }
  assert.ok(ready, 'Production server did not start');
  const post = body => fetch(`${base}/api/download`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post({ mode: 'audio', urls: ['invalid'] })).status, 400);
  const response = await post({ mode: 'audio', urls: ['https://example.com/test'] });
  assert.equal(response.status, 202);
  const job = await response.json();
  let status;
  for (let i = 0; i < 30; i++) {
    status = await (await fetch(`${base}/api/jobs/${job.id}`)).json();
    if (status.status === 'failed') break;
    await delay(300);
  }
  assert.equal(status.status, 'failed', 'Missing worker should report failure');
  console.log('Smoke test passed: home, validation, job creation and worker failure reporting.');
} finally {
  server.kill();
}

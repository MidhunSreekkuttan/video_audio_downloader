import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

// Generate a silent test clip locally. No external media is requested.
const python = path.resolve('.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const ffmpeg = execFileSync(python, ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8' }).trim();
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'media-desk-test-'));
const clip = path.join(temp, 'test.mp4');
execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=purple:s=64x64:d=1', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-shortest', '-c:v', 'libx264', '-c:a', 'aac', '-y', clip]);
const bytes = await fs.readFile(clip);
const media = createServer((_, res) => { res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': bytes.length }); res.end(bytes); });
await new Promise(resolve => media.listen(0, '127.0.0.1', resolve));
const mediaPort = media.address().port;
const base = 'http://127.0.0.1:39842';
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '39842'], { stdio: 'ignore', windowsHide: true });
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(base)).ok) { ready = true; break; } } catch {}
    await delay(500);
  }
  assert.ok(ready, 'Server did not start');
  {
    const urls = [1, 2].map(i => `http://127.0.0.1:${mediaPort}/test.mp4?item=${i}`);
    const inspect = await fetch(`${base}/api/inspect`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ urls }) });
    assert.equal(inspect.status, 202);
    let inspection = await inspect.json();
    for (let i = 0; i < 120 && ['queued', 'running'].includes(inspection.status); i++) {
      await delay(500);
      inspection = await (await fetch(`${base}/api/inspect/${inspection.id}`)).json();
    }
    assert.equal(inspection.status, 'completed', JSON.stringify(inspection));
    assert.equal(inspection.items.length, 2);
    for (const item of inspection.items) {
      assert.ok(item.qualities.video.includes(64), JSON.stringify(item));
      assert.ok(item.qualities.audio.includes(320), JSON.stringify(item));
    }
    const response = await fetch(`${base}/api/download`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ urls, qualities: { audio: [128, 320], video: [480, 1080] } }) });
    assert.equal(response.status, 202);
    const job = await response.json();
    let status = job;
    for (let i = 0; i < 120 && ['queued', 'running'].includes(status.status); i++) {
      await delay(500);
      status = await (await fetch(`${base}/api/jobs/${job.id}`)).json();
    }
    assert.equal(status.status, 'completed', JSON.stringify(status));
    assert.equal(status.files.length, 8, JSON.stringify(status));
    assert.equal(status.files.filter(file => file.endsWith('.mp3')).length, 4);
    assert.equal(status.files.filter(file => file.endsWith('.mp4')).length, 4);
    assert.equal(status.bundle, true);
    const bundle = await fetch(`${base}/api/jobs/${job.id}/bundle`);
    assert.equal(bundle.status, 200);
    assert.ok((await bundle.arrayBuffer()).byteLength > 0);
    for (let i = 0; i < status.files.length; i++) {
      const file = await fetch(`${base}/api/jobs/${job.id}/files/${i}`);
      assert.equal(file.status, 200);
      assert.ok((await file.arrayBuffer()).byteLength > 0);
    }
  }
  console.log('Integration test passed: local MP3 and MP4 conversion and file downloads.');
} finally {
  server.kill();
  media.close();
  await fs.rm(temp, { recursive: true, force: true });
}

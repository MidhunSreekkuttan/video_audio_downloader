const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const lock = path.join(root, '.media-desk-running');
const stop = path.join(root, '.media-desk-stop');
const log = fs.openSync(path.join(root, '.media-desk.log'), 'a');

try {
  fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
} catch {
  try {
    const pid = Number(fs.readFileSync(lock, 'utf8'));
    if (!pid) process.exit(1);
    process.kill(pid, 0);
    process.exit(0);
  } catch (error) {
    if (error.code !== 'ESRCH') process.exit(1);
    fs.unlinkSync(lock);
    fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
  }
}
try { fs.unlinkSync(stop); } catch {}
const child = spawn(process.execPath, [
  path.join(root, 'node_modules/next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', '--port', '3000'
], { cwd: root, windowsHide: true, stdio: ['ignore', log, log] });

const timer = setInterval(() => {
  if (!fs.existsSync(stop)) return;
  if (process.platform === 'win32' && child.pid) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  } else {
    child.kill();
  }
}, 500);
function cleanup() {
  clearInterval(timer);
  for (const file of [lock, stop]) { try { fs.unlinkSync(file); } catch {} }
  try { fs.closeSync(log); } catch {}
}
child.on('error', () => { cleanup(); process.exitCode = 1; });
child.on('exit', cleanup);

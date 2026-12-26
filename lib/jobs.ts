import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';

export type Job = {
  id: string; status: 'queued' | 'running' | 'completed' | 'failed';
  mode: 'audio' | 'video'; total: number; current: number; progress: number;
  title?: string; error?: string; files: string[];
};
const root = path.join(process.cwd(), '.downloads');
export function jobDir(id: string) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)) throw new Error('Invalid job ID');
  return path.join(root, id);
}
export async function readJob(id: string): Promise<Job> {
  return JSON.parse(await fs.readFile(path.join(jobDir(id), 'status.json'), 'utf8'));
}
export async function startJob(urls: string[], mode: Job['mode']) {
  const id = randomUUID();
  const dir = jobDir(id);
  await fs.mkdir(path.join(dir, 'files'), { recursive: true });
  const job: Job = { id, mode, status: 'queued', total: urls.length, current: 0, progress: 0, files: [] };
  await fs.writeFile(path.join(dir, 'status.json'), JSON.stringify(job));
  await fs.writeFile(path.join(dir, 'request.json'), JSON.stringify({ urls }));
  const localPython = path.join(process.cwd(), '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const custom = process.env.PYTHON_BIN || (await fs.access(localPython).then(() => localPython).catch(() => ''));
  const executable = custom || (process.platform === 'win32' ? 'py' : 'python3');
  const args = [...(!custom && process.platform === 'win32' ? ['-3'] : []), path.join(process.cwd(), 'scripts', 'worker.py'), dir];
  const fail = async () => {
    try {
      const existing = await readJob(id);
      if (existing.status === 'queued' || existing.status === 'running') {
        await fs.writeFile(path.join(dir, 'status.json'), JSON.stringify({ ...existing, status: 'failed', error: 'Python worker could not start or stopped unexpectedly. Check Python and dependencies.' }));
      }
    } catch { /* Job may have already finished. */ }
  };
  const child = spawn(/* turbopackIgnore: true */ executable, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', () => { void fail(); });
  child.on('exit', code => { if (code !== 0) void fail(); });
  child.unref();
  return job;
}

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';

export type Qualities = { audio: number[]; video: number[] };
export type Job = {
  id: string; status: 'queued' | 'running' | 'completed' | 'partial' | 'failed';
  mode: 'audio' | 'video' | 'both'; qualities?: Qualities; total: number; current: number; progress: number;
  title?: string; error?: string; files: string[]; bundle?: boolean;
};
const root = process.env.MEDIA_DATA_DIR
  ? path.resolve(/* turbopackIgnore: true */ process.env.MEDIA_DATA_DIR)
  : path.join(process.cwd(), '.downloads');
export function jobDir(id: string) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)) throw new Error('Invalid job ID');
  return path.join(/* turbopackIgnore: true */ root, id);
}
export async function readJob(id: string): Promise<Job> {
  return JSON.parse(await fs.readFile(path.join(jobDir(id), 'status.json'), 'utf8'));
}
export async function startJob(urls: string[], qualities: Qualities, selections?: Qualities[]) {
  const id = randomUUID();
  const dir = jobDir(id);
  await fs.mkdir(path.join(dir, 'files'), { recursive: true });
  const mode = qualities.audio.length && qualities.video.length ? 'both' : qualities.audio.length ? 'audio' : 'video';
  const total = selections ? selections.reduce((n, q) => n + q.audio.length + q.video.length, 0) : urls.length * (qualities.audio.length + qualities.video.length);
  const job: Job = { id, mode, qualities, status: 'queued', total, current: 0, progress: 0, files: [] };
  await fs.writeFile(path.join(dir, 'status.json'), JSON.stringify(job));
  await fs.writeFile(path.join(dir, 'request.json'), JSON.stringify({ urls, selections }));
  await launchWorker(dir, 'worker.py');
  return job;
}
export async function launchWorker(dir: string, script: 'worker.py' | 'probe_media.py') {
  const localPython = path.join(process.cwd(), '.venv', process.platform === 'win32' ? 'Scripts/pythonw.exe' : 'bin/python');
  const custom = process.env.PYTHON_BIN || (await fs.access(localPython).then(() => localPython).catch(() => ''));
  let executable = custom || (process.platform === 'win32' ? 'pyw' : 'python3');
  if (process.platform === 'win32' && /python\.exe$/i.test(executable)) {
    const windowless = executable.replace(/python\.exe$/i, 'pythonw.exe');
    if (await fs.access(windowless).then(() => true).catch(() => false)) executable = windowless;
  }
  const args = [...(!custom && process.platform === 'win32' ? ['-3'] : []), path.join(process.cwd(), 'scripts', script), dir];
  const fail = async () => {
    try {
      const existing = JSON.parse(await fs.readFile(path.join(dir, 'status.json'), 'utf8'));
      if (existing.status === 'queued' || existing.status === 'running') {
        await fs.writeFile(path.join(dir, 'status.json'), JSON.stringify({ ...existing, status: 'failed', error: 'Python worker could not start or stopped unexpectedly. Check Python and dependencies.' }));
      }
    } catch { /* Job may have already finished. */ }
  };
  const child = spawn(/* turbopackIgnore: true */ executable, args, { stdio: 'ignore', windowsHide: true });
  child.on('error', () => { void fail(); });
  child.on('exit', () => { void fail(); });
  child.unref();
}

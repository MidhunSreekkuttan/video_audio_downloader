import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { jobDir, launchWorker, type Qualities } from './jobs';

export type MediaInfo = {
  url: string; title?: string; duration?: number; thumbnail?: string;
  qualities: Qualities; audioBitrate?: number | null; error?: string;
};
export type Inspection = {
  id: string; status: 'queued' | 'running' | 'completed' | 'failed';
  items: MediaInfo[]; error?: string;
};
export async function startInspection(urls: string[]) {
  const id = randomUUID();
  const dir = jobDir(id);
  await fs.mkdir(dir, { recursive: true });
  const inspection: Inspection = { id, status: 'queued', items: [] };
  await fs.writeFile(path.join(dir, 'status.json'), JSON.stringify(inspection));
  await fs.writeFile(path.join(dir, 'request.json'), JSON.stringify({ urls }));
  await launchWorker(dir, 'probe_media.py');
  return inspection;
}
export async function readInspection(id: string): Promise<Inspection> {
  return JSON.parse(await fs.readFile(path.join(jobDir(id), 'status.json'), 'utf8'));
}

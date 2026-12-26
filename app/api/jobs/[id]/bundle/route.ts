import { promises as fs, createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import path from 'node:path';
import { jobDir, readJob } from '@/lib/jobs';
export const runtime = 'nodejs';
export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const job = await readJob(id);
    if (!['completed', 'partial'].includes(job.status) || job.files.length < 2) throw new Error();
    const file = path.join(jobDir(id), 'bundle.zip');
    const stat = await fs.stat(file);
    return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: {
      'Content-Type': 'application/zip', 'Content-Length': String(stat.size),
      'Content-Disposition': 'attachment; filename="media-desk-downloads.zip"'
    }});
  } catch { return new Response('Bundle not found', { status: 404 }); }
}

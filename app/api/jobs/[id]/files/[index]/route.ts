import { promises as fs } from 'node:fs';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import path from 'node:path';
import { jobDir, readJob } from '@/lib/jobs';
export const runtime = 'nodejs';
export async function GET(_: Request, context: { params: Promise<{ id: string; index: string }> }) {
  try {
    const { id, index } = await context.params;
    const job = await readJob(id);
    if (!/^\d+$/.test(index)) throw new Error();
    const name = job.files[Number(index)];
    if (!name || path.basename(name) !== name) throw new Error();
    const file = path.join(jobDir(id), 'files', name);
    const stat = await fs.stat(file);
    const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
    return new Response(stream, {
      headers: {
        'Content-Type': 'application/octet-stream', 'Content-Length': String(stat.size),
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`
      }
    });
  } catch { return new Response('File not found', { status: 404 }); }
}

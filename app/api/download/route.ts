import { NextResponse } from 'next/server';
import { startJob } from '@/lib/jobs';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!['audio', 'video'].includes(body.mode) || !Array.isArray(body.urls) || body.urls.length < 1 || body.urls.length > 10) {
      return NextResponse.json({ error: 'Choose a format and provide 1–10 URLs.' }, { status: 400 });
    }
    const urls: string[] = body.urls;
    if (urls.some(value => {
      if (typeof value !== 'string') return true;
      try { const url = new URL(value); return !['http:', 'https:'].includes(url.protocol) || !url.hostname; } catch { return true; }
    })) return NextResponse.json({ error: 'Enter valid HTTP or HTTPS URLs.' }, { status: 400 });
    return NextResponse.json(await startJob(urls, body.mode), { status: 202 });
  } catch {
    return NextResponse.json({ error: 'Could not start the download.' }, { status: 500 });
  }
}

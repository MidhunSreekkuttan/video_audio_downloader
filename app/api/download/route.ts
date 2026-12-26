import { NextResponse } from 'next/server';
import { startJob, type Qualities } from '@/lib/jobs';
export const runtime = 'nodejs';
function validQualities(q: Qualities) {
  return q && Array.isArray(q.audio) && Array.isArray(q.video) &&
    q.audio.every(n => [128, 192, 256, 320].includes(n)) &&
    q.video.every(n => Number.isInteger(n) && n >= 1 && n <= 8640) &&
    q.audio.length + q.video.length > 0 &&
    new Set(q.audio).size === q.audio.length && new Set(q.video).size === q.video.length;
}
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!Array.isArray(body.urls) || body.urls.length < 1 || body.urls.length > 10) {
      return NextResponse.json({ error: 'Choose a format and provide 1–10 URLs.' }, { status: 400 });
    }
    const urls: string[] = body.urls;
    if (urls.some(value => {
      if (typeof value !== 'string') return true;
      try { const url = new URL(value); return !['http:', 'https:'].includes(url.protocol) || !url.hostname; } catch { return true; }
    })) return NextResponse.json({ error: 'Enter valid HTTP or HTTPS URLs.' }, { status: 400 });
    const qualities = body.qualities ?? { audio: body.mode === 'audio' ? [320] : [], video: body.mode === 'video' ? [1080] : [] };
    if (body.selections !== undefined) {
      if (!Array.isArray(body.selections) || body.selections.length !== urls.length || !body.selections.every(validQualities)) {
        return NextResponse.json({ error: 'Select valid qualities for each link.' }, { status: 400 });
      }
      const selections: Qualities[] = body.selections;
      const combined: Qualities = {
        audio: [...new Set(selections.flatMap(q => q.audio))],
        video: [...new Set(selections.flatMap(q => q.video))]
      };
      return NextResponse.json(await startJob(urls, combined, selections), { status: 202 });
    }
    if (!validQualities(qualities)) {
      return NextResponse.json({ error: 'Select at least one supported audio or video quality.' }, { status: 400 });
    }
    return NextResponse.json(await startJob(urls, qualities), { status: 202 });
  } catch (error) {
    console.error('Could not create download job', error);
    return NextResponse.json({ error: 'Could not start the download.' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { startJob } from '@/lib/jobs';
export const runtime = 'nodejs';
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
    const allowedAudio = [128, 192, 256, 320];
    const allowedVideo = [480, 720, 1080, 1440, 2160];
    if (!Array.isArray(qualities.audio) || !Array.isArray(qualities.video) ||
        !qualities.audio.every((q: number) => allowedAudio.includes(q)) ||
        !qualities.video.every((q: number) => allowedVideo.includes(q)) ||
        !qualities.audio.length && !qualities.video.length ||
        new Set(qualities.audio).size !== qualities.audio.length || new Set(qualities.video).size !== qualities.video.length) {
      return NextResponse.json({ error: 'Select at least one supported audio or video quality.' }, { status: 400 });
    }
    return NextResponse.json(await startJob(urls, qualities), { status: 202 });
  } catch {
    return NextResponse.json({ error: 'Could not start the download.' }, { status: 500 });
  }
}

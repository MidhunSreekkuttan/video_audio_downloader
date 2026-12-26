import { NextResponse } from 'next/server';
import { startInspection } from '@/lib/inspection';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    const { urls } = await request.json();
    if (!Array.isArray(urls) || !urls.length || urls.length > 10 || urls.some(value => {
      if (typeof value !== 'string') return true;
      try { return !['http:', 'https:'].includes(new URL(value).protocol); } catch { return true; }
    })) return NextResponse.json({ error: 'Enter 1–10 valid HTTP or HTTPS links.' }, { status: 400 });
    return NextResponse.json(await startInspection(urls), { status: 202 });
  } catch (error) {
    console.error('Could not create inspection job', error);
    return NextResponse.json({
      error: 'The server could not start inspection. Check deployment logs, Python setup, and writable persistent storage.'
    }, { status: 500 });
  }
}

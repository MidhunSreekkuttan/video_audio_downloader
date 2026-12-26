import { NextResponse } from 'next/server';
import { readJob } from '@/lib/jobs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try { return NextResponse.json(await readJob((await context.params).id)); }
  catch { return NextResponse.json({ error: 'Job not found.' }, { status: 404 }); }
}
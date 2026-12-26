import { NextResponse } from 'next/server';
import { readInspection } from '@/lib/inspection';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try { return NextResponse.json(await readInspection((await context.params).id)); }
  catch { return NextResponse.json({ error: 'Inspection not found.' }, { status: 404 }); }
}

import fs from 'node:fs';
import { NextResponse } from 'next/server';
import { resolveMediaFileOnDisk } from '@/lib/media-storage';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  const resolved = resolveMediaFileOnDisk(segments || []);
  if (!resolved) {
    return NextResponse.json({ error: 'Медіафайл не знайдено' }, { status: 404 });
  }

  const bytes = fs.readFileSync(resolved.absPath);
  return new Response(bytes, {
    headers: {
      'Content-Type': resolved.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

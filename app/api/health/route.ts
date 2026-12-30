import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: 'briefready',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      maxRequestChars: 8000,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

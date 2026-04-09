/**
 * POST /api/translate
 * On-demand news headline translation (EN → KO).
 *
 * Uses Google Translate's public endpoint (no API key required for short texts).
 * Suitable for headline-length strings (~80–120 chars). For production scale,
 * replace with the official Google Cloud Translation API or DeepL.
 *
 * Body:  { text: string }
 * Reply: { translation: string }
 */

import { NextRequest, NextResponse } from 'next/server';

const MAX_LEN = 500;

export async function POST(req: NextRequest) {
  let body: { text?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const text = typeof body.text === 'string' ? body.text.trim().slice(0, MAX_LEN) : '';
  if (!text) {
    return NextResponse.json({ error: 'text is required' }, { status: 400 });
  }

  const url =
    `https://translate.googleapis.com/translate_a/single` +
    `?client=gtx&sl=en&tl=ko&dt=t&q=${encodeURIComponent(text)}`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      // Cache identical translations for 1 hour
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json({ error: `Translate service error ${res.status}` }, { status: 502 });
    }

    // Response shape: [ [ ["translated", "original", ...], ... ], ... ]
    const data = await res.json() as [[string, string][]][];
    const translation = data[0]?.map(pair => pair[0]).join('') ?? '';

    return NextResponse.json({ translation });
  } catch (err) {
    console.error('[translate]', err);
    return NextResponse.json({ error: 'Translation failed' }, { status: 502 });
  }
}

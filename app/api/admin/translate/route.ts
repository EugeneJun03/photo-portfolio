import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

function containsKorean(text: string): boolean {
  return /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(text);
}

async function translateKoToEn(text: string): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed || !containsKorean(trimmed)) {
    return trimmed;
  }

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ko&tl=en&dt=t&q=${encodeURIComponent(
    trimmed
  )}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0',
    },
  });

  if (!res.ok) {
    throw new Error(`번역 응답 오류 (HTTP ${res.status})`);
  }

  const data = (await res.json()) as unknown;
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('번역 데이터 형식을 해석하지 못했습니다.');
  }

  const chunks = data[0] as unknown[];
  const merged = chunks
    .map((segment) =>
      Array.isArray(segment) && typeof segment[0] === 'string'
        ? segment[0]
        : ''
    )
    .join('')
    .trim();

  return merged || trimmed;
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      { error: 'Supabase 환경 변수가 설정되어 있지 않습니다.' },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get('authorization') ?? '';
  const accessToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!accessToken) {
    return NextResponse.json(
      { error: '관리자 인증 정보가 없습니다.' },
      { status: 401 }
    );
  }

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await supabaseUser.auth.getUser(accessToken);

  if (authError || !user) {
    return NextResponse.json(
      { error: '유효하지 않은 관리자 세션입니다.' },
      { status: 401 }
    );
  }

  let texts: Record<string, string> = {};
  try {
    const body = (await request.json()) as { texts?: Record<string, unknown> };
    if (body.texts && typeof body.texts === 'object') {
      for (const [key, val] of Object.entries(body.texts)) {
        if (typeof val === 'string') {
          texts[key] = val;
        }
      }
    }
  } catch {
    return NextResponse.json(
      { error: '잘못된 요청 형식입니다.' },
      { status: 400 }
    );
  }

  const entries = Object.entries(texts);
  if (entries.length === 0) {
    return NextResponse.json({ ok: true, translations: {} });
  }

  try {
    const translatedPairs = await Promise.all(
      entries.map(async ([key, value]) => {
        const translated = await translateKoToEn(value);
        return [key, translated] as const;
      })
    );

    return NextResponse.json({
      ok: true,
      translations: Object.fromEntries(translatedPairs),
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : '자동 번역 중 오류가 발생했습니다.';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
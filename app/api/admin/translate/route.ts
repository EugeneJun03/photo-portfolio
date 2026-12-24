import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

function containsKorean(text: string): boolean {
  return /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(text);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * 0순위 (선택): 환경 변수에 DEEPL_API_KEY가 등록된 경우 공식 API 사용
 */
async function translateWithDeepL(
  text: string,
  apiKey: string
): Promise<string> {
  const host = apiKey.endsWith(':fx')
    ? 'https://api-free.deepl.com'
    : 'https://api.deepl.com';

  const res = await fetch(`${host}/v2/translate`, {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: [text],
      source_lang: 'KO',
      target_lang: 'EN-US',
    }),
  });

  if (!res.ok) {
    throw new Error(`DeepL HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    translations?: Array<{ text?: string }>;
  };
  const translated = data.translations?.[0]?.text?.trim();
  if (!translated) {
    throw new Error('DeepL 응답 비어 있음');
  }

  return translated;
}

/**
 * 1순위: Google GTX POST 방식 (브라우저 헤더 적용)
 */
async function translateWithGoogleGtx(text: string): Promise<string> {
  const body = new URLSearchParams({ q: text });

  const res = await fetch(
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=ko&tl=en&dt=t',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json, text/plain, */*',
      },
      body: body.toString(),
    }
  );

  if (!res.ok) {
    throw new Error(`Google HTTP ${res.status}`);
  }

  const data = (await res.json()) as unknown;
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Google 번역 데이터 파싱 실패');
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

  if (!merged) {
    throw new Error('Google 번역 결과 비어 있음');
  }

  return merged;
}

/**
 * MyMemory API의 쿼리당 500바이트 제한을 넘지 않도록 UTF-8 바이트 기준으로 문장을 안전하게 분할
 */
function splitIntoByteSafeChunks(line: string, maxBytes = 400): string[] {
  if (Buffer.byteLength(line, 'utf8') <= maxBytes) {
    return [line];
  }

  const sentences = line.match(/[^.!?]+[.!?]*\s*/g) ?? [line];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (Buffer.byteLength(current + sentence, 'utf8') <= maxBytes) {
      current += sentence;
      continue;
    }

    if (current.trim()) {
      chunks.push(current.trim());
      current = '';
    }

    if (Buffer.byteLength(sentence, 'utf8') <= maxBytes) {
      current = sentence;
    } else {
      let charChunk = '';
      for (const ch of sentence) {
        if (Buffer.byteLength(charChunk + ch, 'utf8') > maxBytes) {
          if (charChunk.trim()) chunks.push(charChunk.trim());
          charChunk = ch;
        } else {
          charChunk += ch;
        }
      }
      current = charChunk;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

/**
 * 2순위 자동 우회(Fallback): Google 429 발생 시 MyMemory 무료 번역 API로 처리
 */
async function translateWithMyMemory(
  text: string,
  adminEmail?: string
): Promise<string> {
  const chunks = splitIntoByteSafeChunks(text, 400);
  const translatedChunks: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    if (i > 0) {
      await sleep(140);
    }

    const params = new URLSearchParams({
      q: chunks[i],
      langpair: 'ko|en',
    });
    if (adminEmail) {
      params.set('de', adminEmail);
    }

    const res = await fetch(
      `https://api.mymemory.translated.net/get?${params.toString()}`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );

    if (!res.ok) {
      throw new Error(`백업 번역 서버 응답 오류 (HTTP ${res.status})`);
    }

    const data = (await res.json()) as {
      responseStatus?: number | string;
      responseData?: { translatedText?: string };
    };

    const translated = data.responseData?.translatedText?.trim() ?? '';
    if (
      Number(data.responseStatus) !== 200 ||
      !translated ||
      translated.startsWith('MYMEMORY WARNING')
    ) {
      throw new Error('일시적인 번역 호출 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.');
    }

    translatedChunks.push(translated);
  }

  return translatedChunks.join(' ').trim();
}

async function translateSingleLine(
  line: string,
  adminEmail?: string
): Promise<string> {
  const trimmed = line.trim();
  if (!trimmed || !containsKorean(trimmed)) {
    return trimmed;
  }

  const deeplKey = process.env.DEEPL_API_KEY?.trim();
  if (deeplKey) {
    try {
      return await translateWithDeepL(trimmed, deeplKey);
    } catch {
      // DeepL 실패 시 다음 엔진으로 자동 전환
    }
  }

  try {
    return await translateWithGoogleGtx(trimmed);
  } catch {
    // Google HTTP 429 등 발생 시 MyMemory로 즉시 자동 우회
    return await translateWithMyMemory(trimmed, adminEmail);
  }
}

async function translatePreservingParagraphs(
  rawText: string,
  adminEmail?: string
): Promise<string> {
  const trimmed = rawText.trim();
  if (!trimmed || !containsKorean(trimmed)) {
    return trimmed;
  }

  const lines = rawText.split(/\r?\n/);
  const resultLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      resultLines.push('');
      continue;
    }

    if (!containsKorean(line)) {
      resultLines.push(line);
      continue;
    }

    if (resultLines.some((prev) => prev.length > 0)) {
      await sleep(150);
    }

    const translatedLine = await translateSingleLine(line, adminEmail);
    resultLines.push(translatedLine);
  }

  return resultLines.join('\n').trim();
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

  const texts: Record<string, string> = {};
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
    const translations: Record<string, string> = {};
    const memo = new Map<string, string>();
    let networkCallCount = 0;

    for (const [key, value] of entries) {
      const trimmed = value.trim();
      if (!trimmed || !containsKorean(trimmed)) {
        translations[key] = trimmed;
        continue;
      }

      const cached = memo.get(trimmed);
      if (cached !== undefined) {
        translations[key] = cached;
        continue;
      }

      if (networkCallCount > 0) {
        await sleep(160);
      }

      const translated = await translatePreservingParagraphs(
        value,
        user.email ?? undefined
      );
      memo.set(trimmed, translated);
      translations[key] = translated;
      networkCallCount += 1;
    }

    return NextResponse.json({
      ok: true,
      translations,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : '자동 번역 중 오류가 발생했습니다.';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
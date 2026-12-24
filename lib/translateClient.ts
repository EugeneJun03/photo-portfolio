import { hasKoreanText } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export async function translateFieldsToEnglish(
  texts: Record<string, string>
): Promise<Record<string, string>> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) {
    throw new Error('관리자 로그인 세션이 만료되었습니다.');
  }

  const response = await fetch('/api/admin/translate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ texts }),
  });

  const result = (await response.json().catch(() => null)) as
    | { ok?: boolean; translations?: Record<string, string>; error?: string }
    | null;

  if (!response.ok || !result?.ok || !result.translations) {
    throw new Error(
      result?.error ?? `자동 번역 요청에 실패했습니다 (HTTP ${response.status}).`
    );
  }

  return result.translations;
}

export async function translateTagsToEnglish(tags: string[]): Promise<string[]> {
  if (tags.length === 0) return [];
  if (!tags.some((t) => hasKoreanText(t))) return tags;

  const payload: Record<string, string> = {};
  tags.forEach((tag, idx) => {
    payload[`tag_${idx}`] = tag;
  });

  const translated = await translateFieldsToEnglish(payload);
  return tags.map((tag, idx) => (translated[`tag_${idx}`] || tag).trim());
}

/**
 * 사진 업로드 시 한글 입력값으로부터 영문 컬럼 데이터를 안전하게 자동 생성합니다.
 * 번역 서버가 일시적으로 응답하지 않더라도 업로드를 막지 않고 null/빈 배열로 폴백합니다.
 */
export async function buildEnglishPhotoFields(input: {
  title?: string | null;
  caption?: string | null;
  location?: string | null;
  tags?: string[];
}): Promise<{
  title_en: string | null;
  caption_en: string | null;
  location_en: string | null;
  tags_en: string[];
}> {
  try {
    const query: Record<string, string> = {};
    if (input.title && hasKoreanText(input.title)) query.title = input.title;
    if (input.caption && hasKoreanText(input.caption))
      query.caption = input.caption;
    if (input.location && hasKoreanText(input.location))
      query.location = input.location;

    const tags = input.tags ?? [];
    tags.forEach((tag, idx) => {
      if (hasKoreanText(tag)) {
        query[`tag_${idx}`] = tag;
      }
    });

    if (Object.keys(query).length === 0) {
      return {
        title_en: input.title?.trim() || null,
        caption_en: input.caption?.trim() || null,
        location_en: input.location?.trim() || null,
        tags_en: tags,
      };
    }

    const res = await translateFieldsToEnglish(query);

    return {
      title_en:
        (res.title ?? input.title ?? '').trim() || null,
      caption_en:
        (res.caption ?? input.caption ?? '').trim() || null,
      location_en:
        (res.location ?? input.location ?? '').trim() || null,
      tags_en:
        tags.length > 0
          ? tags.map((t, idx) => (res[`tag_${idx}`] ?? t).trim())
          : [],
    };
  } catch {
    return {
      title_en: null,
      caption_en: null,
      location_en: null,
      tags_en: [],
    };
  }
}
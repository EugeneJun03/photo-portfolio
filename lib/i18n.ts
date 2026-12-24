export type Language = 'ko' | 'en';

export function hasKoreanText(value: string | null | undefined): boolean {
  if (!value) return false;
  return /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(value);
}

/**
 * 한국어('ko')가 기본이며, 영어('en') 선택 시 영문 값이 있으면 우선 반환하고
 * 비어 있으면 한국어(기본값)로 자연스럽게 폴백합니다.
 */
export function pickText(
  lang: Language,
  koText: string | null | undefined,
  enText?: string | null | undefined
): string {
  const ko = (koText ?? '').trim();
  const en = (enText ?? '').trim();
  if (lang === 'en') {
    return en || ko;
  }
  return ko || en;
}

export function pickTags(
  lang: Language,
  koTags: string[] | null | undefined,
  enTags?: string[] | null | undefined
): string[] {
  const ko = koTags ?? [];
  const en = (enTags ?? []).filter((t) => t.trim().length > 0);
  if (lang === 'en' && en.length > 0) {
    return en;
  }
  return ko;
}

export function formatPhotoDate(
  iso: string | null | undefined,
  lang: Language
): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  if (lang === 'en') {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  }

  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

const CATEGORY_EN_MAP: Record<string, string> = {
  all: 'All',
  landscape: 'Landscape',
  street: 'Street',
  portrait: 'Portrait',
  travel: 'Travel',
  snap: 'Snap',
  daily: 'Daily',
  architecture: 'Architecture',
  city: 'Cityscape',
  nature: 'Nature',
  night: 'Night',
  bw: 'Monochrome',
  monochrome: 'Monochrome',
  film: 'Film',
  documentary: 'Documentary',
  still: 'Still Life',
  etc: 'Archive',
};

export function getCategoryLabel(
  value: string,
  koLabel: string,
  lang: Language
): string {
  if (lang === 'ko') return koLabel;
  const key = value.trim().toLowerCase();
  if (CATEGORY_EN_MAP[key]) {
    return CATEGORY_EN_MAP[key];
  }
  if (/^[a-z0-9-_]+$/i.test(key) && key.length > 0) {
    return key.charAt(0).toUpperCase() + key.slice(1).replace(/[-_]+/g, ' ');
  }
  return koLabel;
}
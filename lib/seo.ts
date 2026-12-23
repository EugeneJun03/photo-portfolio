import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';

export interface PortfolioMetadataOverrides {
  title?: string;
  description?: string | null;
  path?: string;
  imageUrl?: string | null;
  imageAlt?: string;
}

interface SiteSeoBase {
  siteUrl: string;
  fullBrand: string;
  authorName: string;
  description: string;
  heroOgImageUrl: string | null;
  heroImageAlt: string;
}

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    const clean = vercelProd.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return `https://${clean}`;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    const clean = vercelUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return `https://${clean}`;
  }

  return 'http://localhost:3000';
}

function toSafeMetadataBase(siteUrl: string): URL {
  try {
    return new URL(siteUrl);
  } catch {
    return new URL('http://localhost:3000');
  }
}

/**
 * 카카오톡·인스타그램·디스코드 등 공유 크롤러에서 안정적으로 큰 카드가 뜨도록
 * 1200x630 비율의 최적화된 JPG URL로 변환합니다.
 */
export function getOgImageUrl(imageUrl: string): string {
  if (!imageUrl) return '';
  if (
    !imageUrl.includes('res.cloudinary.com') ||
    !imageUrl.includes('/upload/')
  ) {
    return imageUrl;
  }

  return imageUrl.replace(
    '/upload/',
    '/upload/c_fill,g_auto,w_1200,h_630,f_jpg,q_auto/'
  );
}

async function fetchSiteSeoBase(): Promise<SiteSeoBase> {
  const siteUrl = getSiteUrl();

  try {
    const [profileResult, featuredResult, latestResult] = await Promise.all([
      supabase.from('site_profile').select('*').eq('id', 1).maybeSingle(),
      supabase
        .from('photos')
        .select('image_url, title')
        .eq('is_featured', true)
        .order('hero_order', { ascending: true })
        .order('created_at', { ascending: false })
        .limit(1),
      supabase
        .from('photos')
        .select('image_url, title')
        .order('taken_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(1),
    ]);

    const profile = profileResult.data;
    const authorName =
      String(profile?.name ?? 'Eugene').trim() || 'Eugene';
    const mainTitle =
      String(profile?.brand_title ?? authorName).trim() || 'EUGENE';
    const hasSubtitle = profile
      ? Object.prototype.hasOwnProperty.call(profile, 'brand_subtitle')
      : false;
    const subTitle = hasSubtitle
      ? String(profile?.brand_subtitle ?? '').trim()
      : 'ARCHIVE';
    const fullBrand = subTitle ? `${mainTitle} / ${subTitle}` : mainTitle;

    const headline = String(profile?.headline ?? '').trim();
    const firstBioLine =
      String(profile?.bio ?? '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find(Boolean) ?? '';

    const description =
      headline ||
      firstBioLine ||
      '원본 비율과 빛을 그대로 기록하는 사진 아카이브';

    // 1순위: 히어로 카드덱 1번 사진 -> 2순위: 최신 업로드 사진 -> 3순위: 프로필 사진
    const heroPhoto =
      featuredResult.data?.[0] ?? latestResult.data?.[0] ?? null;
    const rawImage =
      heroPhoto?.image_url ??
      (typeof profile?.avatar_url === 'string' && profile.avatar_url.trim()
        ? profile.avatar_url.trim()
        : null);

    return {
      siteUrl,
      fullBrand,
      authorName,
      description,
      heroOgImageUrl: rawImage ? getOgImageUrl(rawImage) : null,
      heroImageAlt: heroPhoto?.title
        ? `${heroPhoto.title} — ${fullBrand}`
        : `${fullBrand} 대표 사진`,
    };
  } catch {
    return {
      siteUrl,
      fullBrand: 'EUGENE / ARCHIVE',
      authorName: 'Eugene',
      description: '원본 비율과 빛을 그대로 기록하는 사진 아카이브',
      heroOgImageUrl: null,
      heroImageAlt: 'EUGENE / ARCHIVE',
    };
  }
}

export async function buildPortfolioMetadata(
  overrides?: PortfolioMetadataOverrides
): Promise<Metadata> {
  const base = await fetchSiteSeoBase();

  const customTitle = overrides?.title?.trim();
  const pageTitle = customTitle
    ? `${customTitle} — ${base.fullBrand}`
    : `${base.fullBrand} — ${base.authorName}`;

  const customDesc = overrides?.description?.trim();
  const pageDescription = customDesc || base.description;

  const pagePath = overrides?.path
    ? overrides.path.startsWith('/')
      ? overrides.path
      : `/${overrides.path}`
    : '/';
  const pageUrl = `${base.siteUrl}${pagePath === '/' ? '' : pagePath}`;

  const ogImage = overrides?.imageUrl?.trim()
    ? getOgImageUrl(overrides.imageUrl.trim())
    : base.heroOgImageUrl;
  const ogAlt = overrides?.imageAlt?.trim() || base.heroImageAlt;

  return {
    metadataBase: toSafeMetadataBase(base.siteUrl),
    title: pageTitle,
    description: pageDescription,
    alternates: {
      canonical: pagePath,
    },
    openGraph: {
      type: 'website',
      locale: 'ko_KR',
      url: pageUrl,
      siteName: base.fullBrand,
      title: pageTitle,
      description: pageDescription,
      images: ogImage
        ? [
            {
              url: ogImage,
              width: 1200,
              height: 630,
              alt: ogAlt,
              type: 'image/jpeg',
            },
          ]
        : undefined,
    },
    twitter: {
      card: ogImage ? 'summary_large_image' : 'summary',
      title: pageTitle,
      description: pageDescription,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}
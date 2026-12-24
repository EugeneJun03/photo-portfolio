import AboutContent from '@/components/about/AboutContent';
import Header from '@/components/layout/Header';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const FALLBACK_PROFILE = {
  name: 'Eugene',
  name_en: 'Eugene',
  role: 'Photographer & Visual Archivist',
  role_en: 'Photographer & Visual Archivist',
  location: 'Busan, South Korea',
  location_en: 'Busan, South Korea',
  headline: '프레임의 제약 없이, 빛과 시선을 있는 그대로 기록합니다.',
  headline_en:
    'Recording light and perspective as they are, free from fixed frames.',
  bio: 'SNS의 정해진 비율에 맞추기 위해 잘려 나가는 여백과 원래의 구도를 온전히 남기고 싶어 이 아카이브를 만들었습니다.\n\n거리의 스냅, 계절의 빛, 여행 중 마주친 고요한 장면들을 카메라와 렌즈의 기록과 함께 차곡차곡 정리하고 있습니다.',
  bio_en:
    'I created this archive to preserve the original composition and breathing room often cropped away by fixed social media ratios.\n\nStreet snaps, seasonal light, and quiet moments encountered along the way are archived here alongside camera and lens records.',
  instagram_handle: '@your_instagram_id',
  instagram_url: 'https://instagram.com/your_instagram_id',
  email: 'hello@example.com',
  avatar_url: '',
};

export default async function AboutPage() {
  const [photosResult, seriesResult, profileResult] = await Promise.all([
    supabase
      .from('photos')
      .select('camera_model, lens_model, focal_length'),
    supabase
      .from('series')
      .select('id', { count: 'exact', head: true }),
    supabase
      .from('site_profile')
      .select('*')
      .eq('id', 1)
      .maybeSingle(),
  ]);

  const raw = {
    ...FALLBACK_PROFILE,
    ...(profileResult.data ?? {}),
  };

  const rawHandle = String(raw.instagram_handle ?? '').trim();
  const isPlaceholderInsta =
    rawHandle === '@your_instagram_id' ||
    String(raw.instagram_url ?? '').includes('your_instagram_id');
  const instaHandle =
    !isPlaceholderInsta && rawHandle
      ? rawHandle.startsWith('@')
        ? rawHandle
        : `@${rawHandle}`
      : '';
  const instaUrl = isPlaceholderInsta
    ? ''
    : String(raw.instagram_url ?? '').trim() ||
      (instaHandle
        ? `https://instagram.com/${instaHandle.replace(/^@/, '')}`
        : '');
  const rawEmail = String(raw.email ?? '').trim();
  const emailAddr = rawEmail === 'hello@example.com' ? '' : rawEmail;

  const photoRows = photosResult.data ?? [];
  const totalPhotos = photoRows.length;
  const totalSeries = seriesResult.count ?? 0;

  const cameras = new Set<string>();
  const lenses = new Set<string>();
  const focalCounts = new Map<number, number>();

  for (const row of photoRows) {
    if (typeof row.camera_model === 'string' && row.camera_model.trim()) {
      cameras.add(row.camera_model.trim());
    }
    if (typeof row.lens_model === 'string' && row.lens_model.trim()) {
      lenses.add(row.lens_model.trim());
    }
    if (typeof row.focal_length === 'number') {
      focalCounts.set(
        row.focal_length,
        (focalCounts.get(row.focal_length) ?? 0) + 1
      );
    }
  }

  const cameraList = Array.from(cameras).sort((a, b) => a.localeCompare(b));
  const lensList = Array.from(lenses).sort((a, b) => a.localeCompare(b));
  const topFocals = Array.from(focalCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  return (
    <div className="min-h-screen bg-canvas text-ink transition-colors duration-300">
      <Header />
      <AboutContent
        profile={{
          name: String(raw.name ?? 'Eugene'),
          name_en: raw.name_en ? String(raw.name_en) : null,
          role: String(raw.role ?? ''),
          role_en: raw.role_en ? String(raw.role_en) : null,
          location: String(raw.location ?? ''),
          location_en: raw.location_en ? String(raw.location_en) : null,
          headline: String(raw.headline ?? ''),
          headline_en: raw.headline_en ? String(raw.headline_en) : null,
          bio: String(raw.bio ?? ''),
          bio_en: raw.bio_en ? String(raw.bio_en) : null,
          avatar_url: String(raw.avatar_url ?? '').trim(),
          instaHandle,
          instaUrl,
          emailAddr,
        }}
        totalPhotos={totalPhotos}
        totalSeries={totalSeries}
        cameraList={cameraList}
        lensList={lensList}
        topFocals={topFocals}
      />
    </div>
  );
}
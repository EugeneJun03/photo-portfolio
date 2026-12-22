import Link from 'next/link';
import { ArrowUpRight, Camera, Globe, Mail, MapPin } from 'lucide-react';
import Header from '@/components/layout/Header';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const FALLBACK_PROFILE = {
  name: 'Eugene',
  role: 'Photographer & Visual Archivist',
  location: 'Busan, South Korea',
  headline: '프레임의 제약 없이, 빛과 시선을 있는 그대로 기록합니다.',
  bio: 'SNS의 정해진 비율에 맞추기 위해 잘려 나가는 여백과 원래의 구도를 온전히 남기고 싶어 이 아카이브를 만들었습니다.\n\n거리의 스냅, 계절의 빛, 여행 중 마주친 고요한 장면들을 카메라와 렌즈의 기록과 함께 차곡차곡 정리하고 있습니다.',
  instagram_handle: '@your_instagram_id',
  instagram_url: 'https://instagram.com/your_instagram_id',
  email: 'hello@example.com',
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

  const profile = {
    ...FALLBACK_PROFILE,
    ...(profileResult.data ?? {}),
  };

  const bioParagraphs = String(profile.bio ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const instaHandle = String(profile.instagram_handle ?? '').trim();
  const instaUrl =
    String(profile.instagram_url ?? '').trim() ||
    (instaHandle
      ? `https://instagram.com/${instaHandle.replace(/^@/, '')}`
      : '');
  const emailAddr = String(profile.email ?? '').trim();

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

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
        <section className="space-y-6 border-b border-line pb-12">
          <p className="font-mono text-[11px] tracking-[0.24em] text-ink-subtle uppercase">
            About the Photographer
          </p>

          <div className="space-y-2.5">
            <h1 className="font-serif text-4xl font-medium tracking-tight text-ink italic sm:text-5xl">
              {profile.name}
            </h1>
            {(profile.role || profile.location) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                {profile.role && <span>{profile.role}</span>}
                {profile.role && profile.location && (
                  <span className="text-line-strong">·</span>
                )}
                {profile.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-ink-subtle" />
                    {profile.location}
                  </span>
                )}
              </div>
            )}
          </div>

          {profile.headline && (
            <p className="text-lg font-medium leading-relaxed text-ink sm:text-xl">
              {profile.headline}
            </p>
          )}

          {bioParagraphs.length > 0 && (
            <div className="space-y-3 text-sm leading-7 text-ink-muted">
              {bioParagraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          )}

          {(instaUrl || emailAddr) && (
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {instaUrl && (
                <a
                  href={instaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-canvas transition hover:opacity-85"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>
                    Instagram {instaHandle || ''}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}

              {emailAddr && (
                <a
                  href={`mailto:${emailAddr}`}
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs text-ink transition hover:border-line-strong"
                >
                  <Mail className="h-3.5 w-3.5 text-ink-muted" />
                  <span>{emailAddr}</span>
                </a>
              )}
            </div>
          )}
        </section>

        <section className="grid gap-10 py-12 sm:grid-cols-2">
          <div className="space-y-5">
            <h2 className="font-mono text-xs tracking-[0.2em] text-ink-subtle uppercase">
              Archive Stats
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[4px] border border-line bg-card-mat p-5">
                <p className="font-serif text-3xl font-medium text-ink">
                  {totalPhotos}
                </p>
                <p className="mt-1 font-mono text-[11px] tracking-wider text-ink-subtle uppercase">
                  Photographs
                </p>
              </div>
              <div className="rounded-[4px] border border-line bg-card-mat p-5">
                <p className="font-serif text-3xl font-medium text-ink">
                  {totalSeries}
                </p>
                <p className="mt-1 font-mono text-[11px] tracking-wider text-ink-subtle uppercase">
                  Series
                </p>
              </div>
            </div>

            {topFocals.length > 0 && (
              <div className="pt-1">
                <p className="mb-2.5 text-xs text-ink-subtle">
                  자주 사용하는 화각 (EXIF 자동 집계)
                </p>
                <div className="flex flex-wrap gap-2">
                  {topFocals.map(([mm, count]) => (
                    <span
                      key={mm}
                      className="rounded-full border border-line bg-surface px-3 py-1 font-mono text-xs text-ink"
                    >
                      {mm}mm{' '}
                      <span className="text-ink-subtle">({count})</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-5">
            <h2 className="inline-flex items-center gap-1.5 font-mono text-xs tracking-[0.2em] text-ink-subtle uppercase">
              <Camera className="h-3.5 w-3.5" />
              Gear in Use
            </h2>

            {cameraList.length === 0 && lensList.length === 0 ? (
              <p className="text-xs leading-relaxed text-ink-subtle">
                EXIF 정보가 포함된 사진을 업로드하면 사용 중인 카메라와 렌즈 목록이
                이곳에 자동으로 표시됩니다.
              </p>
            ) : (
              <div className="space-y-4 rounded-[4px] border border-line bg-card-mat p-5">
                {cameraList.length > 0 && (
                  <div>
                    <p className="mb-1.5 font-mono text-[11px] tracking-wider text-ink-subtle uppercase">
                      Cameras
                    </p>
                    <ul className="space-y-1 text-sm font-medium text-ink">
                      {cameraList.map((camera) => (
                        <li key={camera}>{camera}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {lensList.length > 0 && (
                  <div
                    className={
                      cameraList.length > 0
                        ? 'border-t border-line pt-3.5'
                        : ''
                    }
                  >
                    <p className="mb-1.5 font-mono text-[11px] tracking-wider text-ink-subtle uppercase">
                      Lenses
                    </p>
                    <ul className="space-y-1 text-sm text-ink-muted">
                      {lensList.map((lens) => (
                        <li key={lens}>{lens}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <div className="border-t border-line pt-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition hover:text-ink"
          >
            전체 사진 갤러리 보러가기
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </main>
    </div>
  );
}
'use client';

import Link from 'next/link';
import { ArrowUpRight, Camera, Globe, Mail, MapPin } from 'lucide-react';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import { pickText } from '@/lib/i18n';

interface AboutProfileData {
  name: string;
  name_en?: string | null;
  role: string;
  role_en?: string | null;
  location: string;
  location_en?: string | null;
  headline: string;
  headline_en?: string | null;
  bio: string;
  bio_en?: string | null;
  avatar_url: string;
  instaHandle: string;
  instaUrl: string;
  emailAddr: string;
}

interface AboutContentProps {
  profile: AboutProfileData;
  totalPhotos: number;
  totalSeries: number;
  cameraList: string[];
  lensList: string[];
  topFocals: [number, number][];
}

export default function AboutContent({
  profile,
  totalPhotos,
  totalSeries,
  cameraList,
  lensList,
  topFocals,
}: AboutContentProps) {
  const { lang } = useLanguage();

  const displayName = pickText(lang, profile.name, profile.name_en);
  const displayRole = pickText(lang, profile.role, profile.role_en);
  const displayLocation = pickText(lang, profile.location, profile.location_en);
  const displayHeadline = pickText(lang, profile.headline, profile.headline_en);
  const displayBio = pickText(lang, profile.bio, profile.bio_en);

  const bioParagraphs = displayBio
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
      <section className="space-y-7 border-b border-line pb-12">
        <p className="font-mono text-[11px] tracking-[0.24em] text-ink-subtle uppercase">
          About the Photographer
        </p>

        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-6">
          <div className="relative h-24 w-24 shrink-0 rounded-full border border-line-strong bg-card-mat p-1.5 shadow-sm sm:h-28 sm:w-28">
            <div
              data-photo-guard
              className="photo-guard relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-surface-muted"
            >
              {profile.avatar_url ? (
                <img
                  src={getOptimizedImageUrl(profile.avatar_url, 400)}
                  alt={`${displayName} Instagram profile`}
                  draggable={false}
                  className="h-full w-full object-cover"
                />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  className="h-7 w-7 text-ink-subtle"
                >
                  <path
                    d="M4 9V4H9M15 4H20V9M4 15V20H9M15 20H20V15"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="square"
                  />
                  <circle cx="12" cy="12" r="1.6" fill="currentColor" />
                </svg>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
              <h1 className="font-serif text-4xl font-medium tracking-tight text-ink italic sm:text-5xl">
                {displayName}
              </h1>
              {profile.instaHandle && (
                <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-xs text-ink-muted">
                  {profile.instaHandle}
                </span>
              )}
            </div>

            {(displayRole || displayLocation) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                {displayRole && <span>{displayRole}</span>}
                {displayRole && displayLocation && (
                  <span className="text-line-strong">·</span>
                )}
                {displayLocation && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-ink-subtle" />
                    {displayLocation}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {displayHeadline && (
          <p className="text-lg font-medium leading-relaxed text-ink sm:text-xl">
            {displayHeadline}
          </p>
        )}

        {bioParagraphs.length > 0 && (
          <div className="space-y-3 text-sm leading-7 text-ink-muted">
            {bioParagraphs.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>
        )}

        {(profile.instaUrl || profile.emailAddr) && (
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {profile.instaUrl && (
              <a
                href={profile.instaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-canvas transition hover:opacity-85"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Instagram {profile.instaHandle}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            )}

            {profile.emailAddr && (
              <a
                href={`mailto:${profile.emailAddr}`}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs text-ink transition hover:border-line-strong"
              >
                <Mail className="h-3.5 w-3.5 text-ink-muted" />
                <span>{profile.emailAddr}</span>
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
                {lang === 'en'
                  ? 'Frequently Used Focal Lengths (From EXIF)'
                  : '자주 사용하는 화각 (EXIF 자동 집계)'}
              </p>
              <div className="flex flex-wrap gap-2">
                {topFocals.map(([mm, count]) => (
                  <span
                    key={mm}
                    className="rounded-full border border-line bg-surface px-3 py-1 font-mono text-xs text-ink"
                  >
                    {mm}mm <span className="text-ink-subtle">({count})</span>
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
              {lang === 'en'
                ? 'Cameras and lenses in use will automatically appear here once photographs with EXIF metadata are uploaded.'
                : 'EXIF 정보가 포함된 사진을 업로드하면 사용 중인 카메라와 렌즈 목록이 이곳에 자동으로 표시됩니다.'}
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
                    cameraList.length > 0 ? 'border-t border-line pt-3.5' : ''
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
          {lang === 'en'
            ? 'Explore full photo gallery'
            : '전체 사진 갤러리 보러가기'}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </main>
  );
}
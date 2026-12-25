'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Calendar, Camera } from 'lucide-react';
import Lightbox, { type LaunchOrigin } from '@/components/gallery/Lightbox';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import { formatPhotoDate, pickText } from '@/lib/i18n';
import type { PhotoWithSeries, Series } from '@/types/photo';

interface SeriesNavItem {
  title: string;
  title_en?: string | null;
  slug: string;
}

interface SeriesEditorialViewProps {
  series: Series;
  photos: PhotoWithSeries[];
  prevSeries: SeriesNavItem | null;
  nextSeries: SeriesNavItem | null;
}

export default function SeriesEditorialView({
  series,
  photos,
  prevSeries,
  nextSeries,
}: SeriesEditorialViewProps) {
  const { lang } = useLanguage();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [launchOrigin, setLaunchOrigin] = useState<LaunchOrigin | null>(null);
  const frameRefs = useRef(new Map<string, HTMLElement>());

  const seriesMeta = useMemo(() => {
    const cameras = new Set<string>();
    const years: number[] = [];

    for (const photo of photos) {
      if (photo.camera_model) cameras.add(photo.camera_model);
      if (photo.taken_at) {
        const y = new Date(photo.taken_at).getFullYear();
        if (!Number.isNaN(y)) years.push(y);
      }
    }

    const minYear = years.length > 0 ? Math.min(...years) : null;
    const maxYear = years.length > 0 ? Math.max(...years) : null;
    const yearRange =
      minYear && maxYear
        ? minYear === maxYear
          ? `${minYear}`
          : `${minYear} — ${maxYear}`
        : null;

    return {
      cameras: Array.from(cameras),
      yearRange,
    };
  }, [photos]);

  function openFromFrame(photoId: string, index: number) {
    const frameEl = frameRefs.current.get(photoId);
    if (frameEl) {
      const rect = frameEl.getBoundingClientRect();
      const originX = rect.left + rect.width / 2 - window.innerWidth / 2;
      const originY = rect.top + rect.height / 2 - window.innerHeight / 2;
      const originScale = Math.max(
        0.2,
        Math.min(0.88, rect.width / Math.min(window.innerWidth * 0.82, 1100))
      );
      setLaunchOrigin({
        photoId,
        x: originX,
        y: originY,
        scale: originScale,
      });
    } else {
      setLaunchOrigin(null);
    }

    setSelectedIndex(index);
  }

  return (
    <article className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      {/* 상단 연작 인트로 */}
      <motion.header
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] as const }}
        className="mb-14 space-y-5 border-b border-line pb-10 sm:mb-20"
      >
        <Link
          href="/series"
          className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {lang === 'en' ? 'All Series' : '모든 연작으로'}
        </Link>

        <div className="space-y-3">
          <p className="font-mono text-[11px] tracking-[0.24em] text-ink-subtle uppercase">
            Exhibition Series · {photos.length} Photographs
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-5xl">
            {pickText(lang, series.title, series.title_en)}
          </h1>
          {(series.description || series.description_en) && (
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
              {pickText(lang, series.description, series.description_en)}
            </p>
          )}
        </div>

        {(seriesMeta.yearRange || seriesMeta.cameras.length > 0) && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-ink-subtle">
            {seriesMeta.yearRange && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                {seriesMeta.yearRange}
              </span>
            )}
            {seriesMeta.cameras.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5" />
                {seriesMeta.cameras.join(', ')}
              </span>
            )}
          </div>
        )}
      </motion.header>

      {/* 에디토리얼 사진 시퀀스 */}
      {photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface/40 py-24 text-center">
          <p className="text-sm text-ink-muted">
            이 연작에 아직 등록된 사진이 없습니다.
          </p>
          <Link
            href="/admin"
            className="mt-4 inline-block rounded-full border border-line-strong bg-surface px-4 py-1.5 text-xs text-ink transition hover:bg-surface-muted"
          >
            사진 추가하기
          </Link>
        </div>
      ) : (
        <div className="space-y-16 sm:space-y-24">
          {photos.map((photo, index) => {
            const exifLine = [
              photo.camera_model,
              photo.focal_length !== null ? `${photo.focal_length}mm` : null,
              photo.aperture !== null ? `f/${photo.aperture}` : null,
              photo.shutter_speed ? `${photo.shutter_speed}s` : null,
              photo.iso !== null ? `ISO ${photo.iso}` : null,
            ]
              .filter(Boolean)
              .join(' · ');

            const photoTitle = pickText(lang, photo.title, photo.title_en);
            const photoCaption = pickText(
              lang,
              photo.caption,
              photo.caption_en
            );
            const photoLocation = pickText(
              lang,
              photo.location,
              photo.location_en
            );
            const dateStr = formatPhotoDate(photo.taken_at, lang);
            const isPortrait = photo.height > photo.width;

            return (
              <motion.figure
                key={photo.id}
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{
                  duration: 0.55,
                  ease: [0.22, 1, 0.36, 1] as const,
                }}
                className="space-y-4"
              >
                <div
                  ref={(el) => {
                    if (el) {
                      frameRefs.current.set(photo.id, el);
                    } else {
                      frameRefs.current.delete(photo.id);
                    }
                  }}
                  onClick={() => openFromFrame(photo.id, index)}
                  className={`group mx-auto cursor-zoom-in rounded-[4px] border border-line bg-card-mat p-2.5 transition-colors duration-300 hover:border-line-strong sm:p-3.5 ${
                    isPortrait ? 'max-w-2xl' : 'w-full'
                  }`}
                >
                  <div
                    data-photo-guard
                    className="photo-guard relative overflow-hidden rounded-[2px] bg-surface-muted"
                  >
                    <img
                      src={getOptimizedImageUrl(photo.image_url, 1800)}
                      alt={
                        photoTitle ||
                        `${pickText(lang, series.title, series.title_en)} #${index + 1}`
                      }
                      loading={index < 2 ? 'eager' : 'lazy'}
                      draggable={false}
                      className="h-auto w-full object-contain transition duration-500 ease-out group-hover:scale-[1.01]"
                    />
                  </div>
                </div>

                <figcaption
                  className={`mx-auto flex flex-col gap-1.5 px-0.5 sm:flex-row sm:items-baseline sm:justify-between ${
                    isPortrait ? 'max-w-2xl' : 'w-full'
                  }`}
                >
                  <div className="flex items-baseline gap-3">
                    <span className="font-serif text-base italic text-ink-subtle">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div>
                      {photoTitle && (
                        <p className="text-sm font-medium text-ink">
                          {photoTitle}
                        </p>
                      )}
                      {photoCaption && (
                        <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                          {photoCaption}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pl-7 font-mono text-[11px] text-ink-subtle sm:pl-0 sm:text-right">
                    {exifLine && <p>{exifLine}</p>}
                    {(dateStr || photoLocation) && (
                      <p className="mt-0.5 opacity-80">
                        {[dateStr, photoLocation]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </figcaption>
              </motion.figure>
            );
          })}
        </div>
      )}

      {/* 하단 이전/다음 연작 이동 */}
      {(prevSeries || nextSeries) && (
        <nav className="mt-20 grid gap-4 border-t border-line pt-10 sm:grid-cols-2">
          <div>
            {prevSeries && (
              <Link
                href={`/series/${prevSeries.slug}`}
                className="group inline-flex flex-col gap-1 text-left"
              >
                <span className="inline-flex items-center gap-1 font-mono text-[11px] tracking-wider text-ink-subtle uppercase transition group-hover:text-ink-muted">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Previous Series
                </span>
                <span className="text-base font-medium text-ink transition group-hover:opacity-75">
                  {pickText(lang, prevSeries.title, prevSeries.title_en)}
                </span>
              </Link>
            )}
          </div>

          <div className="sm:text-right">
            {nextSeries && (
              <Link
                href={`/series/${nextSeries.slug}`}
                className="group inline-flex flex-col gap-1 sm:items-end"
              >
                <span className="inline-flex items-center gap-1 font-mono text-[11px] tracking-wider text-ink-subtle uppercase transition group-hover:text-ink-muted">
                  Next Series
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
                <span className="text-base font-medium text-ink transition group-hover:opacity-75">
                  {pickText(lang, nextSeries.title, nextSeries.title_en)}
                </span>
              </Link>
            )}
          </div>
        </nav>
      )}

      <Lightbox
        photos={photos}
        currentIndex={selectedIndex}
        onClose={() => setSelectedIndex(null)}
        onSelectIndex={(nextIdx) => {
          setLaunchOrigin(null);
          setSelectedIndex(nextIdx);
        }}
        launchOrigin={launchOrigin}
      />
    </article>
  );
}
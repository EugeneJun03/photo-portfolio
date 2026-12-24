'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import FilterBar from '@/components/gallery/FilterBar';
import HeroCardFan from '@/components/gallery/HeroCardFan';
import Lightbox, { type LaunchOrigin } from '@/components/gallery/Lightbox';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { useSmoothScroll } from '@/components/layout/SmoothScroll';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import { pickText } from '@/lib/i18n';
import type {
  HeroCardRatio,
  PhotoFilters,
  PhotoWithSeries,
  Series,
} from '@/types/photo';

interface PhotoGalleryProps {
  photos: PhotoWithSeries[];
  seriesList: Series[];
  heroCardRatio: HeroCardRatio;
}

interface GalleryColumnItem {
  photo: PhotoWithSeries;
  index: number;
}

function matchesFilters(photo: PhotoWithSeries, filters: PhotoFilters) {
  if (filters.category && photo.category !== filters.category) return false;
  if (filters.seriesId && photo.series_id !== filters.seriesId) return false;
  if (filters.year) {
    if (!photo.taken_at) return false;
    const year = String(new Date(photo.taken_at).getFullYear());
    if (year !== filters.year) return false;
  }
  if (filters.cameraModel && photo.camera_model !== filters.cameraModel) {
    return false;
  }
  if (
    filters.focalLength !== null &&
    filters.focalLength !== undefined &&
    photo.focal_length !== filters.focalLength
  ) {
    return false;
  }
  return true;
}

export default function PhotoGallery({
  photos,
  seriesList,
  heroCardRatio,
}: PhotoGalleryProps) {
  const { lang } = useLanguage();
  const { scrollToElement } = useSmoothScroll();

  const [filters, setFilters] = useState({} as PhotoFilters);
  const [selectedIndex, setSelectedIndex] = useState(null as number | null);
  const [spotlightId, setSpotlightId] = useState(null as string | null);
  const [launchOrigin, setLaunchOrigin] = useState(null as LaunchOrigin | null);
  const [columnCount, setColumnCount] = useState(3);

  const gallerySectionRef = useRef(null as HTMLElement | null);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const timersRef = useRef([] as number[]);

  function clearPendingTimers() {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }

  useEffect(() => {
    return () => clearPendingTimers();
  }, []);

  useEffect(() => {
    function updateColumns() {
      if (window.innerWidth < 640) {
        setColumnCount(1);
      } else if (window.innerWidth < 1024) {
        setColumnCount(2);
      } else {
        setColumnCount(3);
      }
    }

    updateColumns();
    window.addEventListener('resize', updateColumns);
    return () => window.removeEventListener('resize', updateColumns);
  }, []);

  const filteredPhotos = useMemo(() => {
    return photos.filter((photo) => matchesFilters(photo, filters));
  }, [photos, filters]);

  const columns = useMemo(() => {
    const cols: GalleryColumnItem[][] = Array.from(
      { length: columnCount },
      () => []
    );
    const heights = Array.from({ length: columnCount }, () => 0);

    filteredPhotos.forEach((photo, index) => {
      let shortestCol = 0;
      for (let i = 1; i < columnCount; i++) {
        if (heights[i] < heights[shortestCol]) {
          shortestCol = i;
        }
      }
      cols[shortestCol].push({ photo, index });
      const ratio = photo.width > 0 ? photo.height / photo.width : 1;
      heights[shortestCol] += ratio;
    });

    return cols;
  }, [filteredPhotos, columnCount]);

  function captureOriginAndOpen(photoId: string, targetIndex: number) {
    const cardEl = cardRefs.current.get(photoId);
    if (cardEl) {
      const rect = cardEl.getBoundingClientRect();
      const originX = rect.left + rect.width / 2 - window.innerWidth / 2;
      const originY = rect.top + rect.height / 2 - window.innerHeight / 2;
      const originScale = Math.max(
        0.18,
        Math.min(0.85, rect.width / Math.min(window.innerWidth * 0.78, 1100))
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

    setSelectedIndex(targetIndex);
  }

  function handleHeroSelectPhoto(photoId: string) {
    clearPendingTimers();

    const targetPhoto = photos.find((p) => p.id === photoId);
    if (!targetPhoto) return;

    const visibleNow = matchesFilters(targetPhoto, filters);
    const activeList = visibleNow ? filteredPhotos : photos;
    if (!visibleNow) {
      setFilters({});
    }

    const targetIndex = activeList.findIndex((p) => p.id === photoId);
    if (targetIndex === -1) return;

    setSpotlightId(photoId);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const cardEl = cardRefs.current.get(photoId);
        if (!cardEl) {
          setSpotlightId(null);
          captureOriginAndOpen(photoId, targetIndex);
          return;
        }

        scrollToElement(cardEl, {
          duration: 1.05,
          onComplete: () => {
            const openTimer = window.setTimeout(() => {
              captureOriginAndOpen(photoId, targetIndex);
              const clearTimer = window.setTimeout(() => {
                setSpotlightId(null);
              }, 350);
              timersRef.current.push(clearTimer);
            }, 260);
            timersRef.current.push(openTimer);
          },
        });
      });
    });
  }

  function handleScrollToGallery() {
    if (gallerySectionRef.current) {
      scrollToElement(gallerySectionRef.current, {
        offset: -76,
        duration: 0.9,
      });
    }
  }

  function handleFilterChange(next: PhotoFilters) {
    clearPendingTimers();
    setSpotlightId(null);
    setSelectedIndex(null);
    setFilters(next);
  }

  if (photos.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line py-28 text-center">
          <p className="text-sm text-ink">아직 공개된 사진이 없습니다.</p>
          <p className="mt-1 text-xs text-ink-muted">
            곧 새로운 사진 아카이브가 업데이트될 예정입니다.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <HeroCardFan
        photos={photos}
        totalCount={photos.length}
        cardRatio={heroCardRatio}
        onSelectPhoto={handleHeroSelectPhoto}
        onScrollToGallery={handleScrollToGallery}
      />

      <section
        ref={gallerySectionRef}
        id="gallery-archive"
        className="mx-auto max-w-7xl space-y-8 px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
      >
        <div className="flex flex-col gap-1">
          <p className="font-mono text-[11px] tracking-[0.22em] text-ink-subtle uppercase">
            Complete Collection
          </p>
          <h2 className="font-serif text-2xl font-medium text-ink sm:text-3xl">
            Archive Gallery
          </h2>
        </div>

        <FilterBar
          photos={photos}
          seriesList={seriesList}
          filters={filters}
          onChange={handleFilterChange}
          filteredCount={filteredPhotos.length}
        />

        {filteredPhotos.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-sm text-ink-muted">
              {lang === 'en'
                ? 'No photographs match the selected filters.'
                : '선택한 조건에 맞는 사진이 없습니다.'}
            </p>
            <button
              type="button"
              onClick={() => handleFilterChange({})}
              className="mt-4 rounded-full border border-line-strong px-4 py-1.5 text-xs text-ink transition hover:bg-surface-muted"
            >
              {lang === 'en' ? 'View all photos' : '전체 사진 보기'}
            </button>
          </div>
        ) : (
          <div
            className="grid items-start gap-6 sm:gap-7 lg:gap-8"
            style={{
              gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
            }}
          >
            {columns.map((column, colIdx) => (
              <div key={colIdx} className="flex flex-col gap-6 sm:gap-7 lg:gap-8">
                <AnimatePresence mode="popLayout">
                  {column.map(({ photo, index }) => {
                    const isSpotlighted = spotlightId === photo.id;
                    const isDimmed =
                      spotlightId !== null && spotlightId !== photo.id;

                    const quickMeta = [
                      photo.camera_model,
                      photo.focal_length !== null
                        ? `${photo.focal_length}mm`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    const photoTitle = pickText(
                      lang,
                      photo.title,
                      photo.title_en
                    );
                    const photoLocation = pickText(
                      lang,
                      photo.location,
                      photo.location_en
                    );
                    const seriesTitle = photo.series
                      ? pickText(
                          lang,
                          photo.series.title,
                          photo.series.title_en
                        )
                      : '';

                    return (
                      <motion.figure
                        key={photo.id}
                        data-photo-guard
                        ref={(el) => {
                          if (el) {
                            cardRefs.current.set(photo.id, el);
                          } else {
                            cardRefs.current.delete(photo.id);
                          }
                        }}
                        layout
                        initial={{ opacity: 0, y: 18 }}
                        animate={{
                          opacity: isDimmed ? 0.42 : 1,
                          scale: isSpotlighted ? 1.03 : 1,
                          y: 0,
                        }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{
                          duration: 0.36,
                          ease: [0.22, 1, 0.36, 1] as const,
                        }}
                        onClick={() => captureOriginAndOpen(photo.id, index)}
                        className={`photo-guard group relative cursor-zoom-in overflow-hidden rounded-[3px] bg-surface-muted ring-1 transition-shadow duration-300 ${
                          isSpotlighted
                            ? 'z-20 shadow-2xl ring-2 ring-ink'
                            : 'ring-line hover:ring-line-strong'
                        }`}
                        style={{
                          aspectRatio:
                            photo.width > 0 && photo.height > 0
                              ? `${photo.width} / ${photo.height}`
                              : '4 / 3',
                        }}
                      >
                        <img
                          src={getOptimizedImageUrl(photo.image_url, 1200)}
                          alt={
                            photoTitle ||
                            (lang === 'en'
                              ? 'Portfolio photo'
                              : '포트폴리오 사진')
                          }
                          loading="lazy"
                          draggable={false}
                          className="h-full w-full object-cover transition duration-500 ease-out group-hover:scale-[1.025]"
                        />

                        {isSpotlighted && (
                          <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-full bg-ink px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-canvas uppercase shadow-md">
                            Selected
                          </div>
                        )}

                        <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                          {photoTitle && (
                            <p className="truncate text-sm font-medium text-white">
                              {photoTitle}
                            </p>
                          )}
                          {photoLocation && (
                            <p className="truncate text-xs text-neutral-200">
                              {photoLocation}
                            </p>
                          )}
                          {seriesTitle && (
                            <p className="truncate text-xs text-neutral-300">
                              {seriesTitle}
                            </p>
                          )}
                          {quickMeta && (
                            <p className="mt-0.5 truncate font-mono text-[11px] text-neutral-300">
                              {quickMeta}
                            </p>
                          )}
                        </figcaption>
                      </motion.figure>
                    );
                  })}
                </AnimatePresence>
              </div>
            ))}
          </div>
        )}

        <Lightbox
          photos={filteredPhotos}
          currentIndex={selectedIndex}
          onClose={() => setSelectedIndex(null)}
          onSelectIndex={(nextIdx) => {
            setLaunchOrigin(null);
            setSelectedIndex(nextIdx);
          }}
          launchOrigin={launchOrigin}
        />
      </section>
    </div>
  );
}
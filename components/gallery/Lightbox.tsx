'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Info,
  MapPin,
  X,
} from 'lucide-react';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import { formatPhotoDate, pickTags, pickText } from '@/lib/i18n';
import type { PhotoWithSeries } from '@/types/photo';

export interface LaunchOrigin {
  photoId: string;
  x: number;
  y: number;
  scale: number;
}

interface LightboxProps {
  photos: PhotoWithSeries[];
  currentIndex: number | null;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  launchOrigin?: LaunchOrigin | null;
}

const ARROW_AUTO_HIDE_MS = 1800;

export default function Lightbox({
  photos,
  currentIndex,
  onClose,
  onSelectIndex,
  launchOrigin,
}: LightboxProps) {
  const { lang } = useLanguage();
  const [showInfo, setShowInfo] = useState(true);
  const [autoHideEnabled, setAutoHideEnabled] = useState(false);
  const [arrowsVisible, setArrowsVisible] = useState(true);

  const swipeStartXRef = useRef(null as number | null);
  const didSwipeRef = useRef(false);
  const hideArrowsTimerRef = useRef(null as number | null);

  const photo = currentIndex !== null ? photos[currentIndex] ?? null : null;
  const hasPrev = currentIndex !== null && currentIndex > 0;
  const hasNext = currentIndex !== null && currentIndex < photos.length - 1;

  // 모바일 화면 폭(< 768px) 또는 터치 중심 기기(스마트폰 가로 모드 포함)에서만 자동 숨김 활성화
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px), (pointer: coarse)');
    const handleChange = () => {
      setAutoHideEnabled(mq.matches);
    };

    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const clearArrowsTimer = useCallback(() => {
    if (hideArrowsTimerRef.current !== null) {
      window.clearTimeout(hideArrowsTimerRef.current);
      hideArrowsTimerRef.current = null;
    }
  }, []);

  const wakeArrows = useCallback(() => {
    setArrowsVisible(true);
    clearArrowsTimer();
    hideArrowsTimerRef.current = window.setTimeout(() => {
      setArrowsVisible(false);
    }, ARROW_AUTO_HIDE_MS);
  }, [clearArrowsTimer]);

  // 라이트박스가 열리거나 사진이 바뀔 때 화살표를 잠시 보여준 뒤 타이머 재시작
  useEffect(() => {
    if (currentIndex === null) {
      clearArrowsTimer();
      return;
    }

    if (autoHideEnabled) {
      wakeArrows();
    } else {
      clearArrowsTimer();
      setArrowsVisible(true);
    }

    return () => {
      clearArrowsTimer();
    };
  }, [currentIndex, autoHideEnabled, wakeArrows, clearArrowsTimer]);

  const handleUserInteraction = useCallback(() => {
    if (!autoHideEnabled) return;
    wakeArrows();
  }, [autoHideEnabled, wakeArrows]);

  useEffect(() => {
    if (currentIndex === null) return;

    const scrollbarGap =
      window.innerWidth - document.documentElement.clientWidth;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;

    document.body.style.overflow = 'hidden';
    if (scrollbarGap > 0) {
      document.body.style.paddingRight = `${scrollbarGap}px`;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      } else if (
        e.key === 'ArrowLeft' &&
        currentIndex !== null &&
        currentIndex > 0
      ) {
        onSelectIndex(currentIndex - 1);
      } else if (
        e.key === 'ArrowRight' &&
        currentIndex !== null &&
        currentIndex < photos.length - 1
      ) {
        onSelectIndex(currentIndex + 1);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentIndex, photos.length, onClose, onSelectIndex]);

  const exifSummary = photo
    ? [
        photo.focal_length !== null ? `${photo.focal_length}mm` : null,
        photo.aperture !== null ? `f/${photo.aperture}` : null,
        photo.shutter_speed ? `${photo.shutter_speed}s` : null,
        photo.iso !== null ? `ISO ${photo.iso}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const displayTitle = photo
    ? pickText(lang, photo.title, photo.title_en)
    : '';
  const displayCaption = photo
    ? pickText(lang, photo.caption, photo.caption_en)
    : '';
  const displayLocation = photo
    ? pickText(lang, photo.location, photo.location_en)
    : '';
  const displaySeriesTitle = photo?.series
    ? pickText(lang, photo.series.title, photo.series.title_en)
    : '';
  const seriesSlug = photo?.series?.slug ?? null;
  const displayTags = photo
    ? pickTags(lang, photo.tags, photo.tags_en)
    : [];
  const formattedDate = photo ? formatPhotoDate(photo.taken_at, lang) : null;

  const isFromCardOrigin = Boolean(
    photo && launchOrigin && launchOrigin.photoId === photo.id
  );
  const showNavArrows = !autoHideEnabled || arrowsVisible;

  return (
    <AnimatePresence>
      {photo && currentIndex !== null && (
        <motion.div
          key="lightbox-backdrop"
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          onPointerDownCapture={handleUserInteraction}
          onPointerMoveCapture={handleUserInteraction}
          onTouchStartCapture={handleUserInteraction}
          onTouchMoveCapture={handleUserInteraction}
          onClick={() => {
            if (didSwipeRef.current) {
              didSwipeRef.current = false;
              return;
            }
            onClose();
          }}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-neutral-950/95 backdrop-blur-md select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between px-4 py-3 sm:px-6"
          >
            <span className="text-xs tabular-nums text-neutral-400">
              {currentIndex + 1} / {photos.length}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowInfo((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                  showInfo
                    ? 'border-neutral-600 bg-neutral-800 text-white'
                    : 'border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-white'
                }`}
              >
                <Info className="h-3.5 w-3.5" />
                <span>EXIF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={lang === 'en' ? 'Close' : '닫기'}
                className="rounded-full border border-neutral-800 p-2 text-neutral-300 transition hover:border-neutral-600 hover:bg-neutral-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            onTouchStart={(e) => {
              didSwipeRef.current = false;
              swipeStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchMove={(e) => {
              if (swipeStartXRef.current === null) return;
              const currentX = e.touches[0]?.clientX ?? swipeStartXRef.current;
              if (Math.abs(currentX - swipeStartXRef.current) > 12) {
                didSwipeRef.current = true;
              }
            }}
            onTouchEnd={(e) => {
              if (swipeStartXRef.current === null) return;
              const endX =
                e.changedTouches[0]?.clientX ?? swipeStartXRef.current;
              const diff = endX - swipeStartXRef.current;
              swipeStartXRef.current = null;

              if (diff > 52 && hasPrev) {
                onSelectIndex(currentIndex - 1);
              } else if (diff < -52 && hasNext) {
                onSelectIndex(currentIndex + 1);
              }
            }}
            className="relative flex min-h-0 flex-1 items-center justify-center px-4 sm:px-14"
          >
            {hasPrev && (
              <button
                type="button"
                aria-label={lang === 'en' ? 'Previous photo' : '이전 사진'}
                aria-hidden={!showNavArrows}
                tabIndex={showNavArrows ? 0 : -1}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectIndex(currentIndex - 1);
                }}
                className={`absolute left-3 z-20 rounded-full border border-neutral-800 bg-neutral-900/75 p-2.5 text-neutral-200 backdrop-blur-sm transition-all duration-300 hover:border-neutral-600 hover:bg-neutral-800 sm:left-5 ${
                  showNavArrows
                    ? 'pointer-events-auto opacity-100'
                    : 'pointer-events-none opacity-0'
                }`}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={photo.id}
                data-photo-guard
                initial={
                  isFromCardOrigin && launchOrigin
                    ? {
                        opacity: 0.72,
                        x: launchOrigin.x,
                        y: launchOrigin.y,
                        scale: launchOrigin.scale,
                      }
                    : { opacity: 0, scale: 0.97 }
                }
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={
                  isFromCardOrigin
                    ? {
                        duration: 0.52,
                        ease: [0.16, 1, 0.3, 1] as const,
                      }
                    : {
                        duration: 0.22,
                        ease: [0.22, 1, 0.36, 1] as const,
                      }
                }
                onClick={(e) => e.stopPropagation()}
                className="photo-guard relative flex max-h-full max-w-full items-center justify-center"
              >
                <img
                  src={getOptimizedImageUrl(photo.image_url, 2200)}
                  alt={
                    displayTitle ||
                    (lang === 'en' ? 'Portfolio photograph' : '포트폴리오 사진')
                  }
                  draggable={false}
                  className="max-h-[76vh] w-auto max-w-[92vw] rounded-[2px] object-contain shadow-2xl"
                />
              </motion.div>
            </AnimatePresence>

            {hasNext && (
              <button
                type="button"
                aria-label={lang === 'en' ? 'Next photo' : '다음 사진'}
                aria-hidden={!showNavArrows}
                tabIndex={showNavArrows ? 0 : -1}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectIndex(currentIndex + 1);
                }}
                className={`absolute right-3 z-20 rounded-full border border-neutral-800 bg-neutral-900/75 p-2.5 text-neutral-200 backdrop-blur-sm transition-all duration-300 hover:border-neutral-600 hover:bg-neutral-800 sm:right-5 ${
                  showNavArrows
                    ? 'pointer-events-auto opacity-100'
                    : 'pointer-events-none opacity-0'
                }`}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>

          <AnimatePresence>
            {showInfo && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 12 }}
                transition={{ duration: 0.2 }}
                onClick={(e) => e.stopPropagation()}
                className="border-t border-neutral-900 bg-neutral-950/90 px-4 py-4 sm:px-8"
              >
                <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {displayTitle && (
                        <h2 className="text-sm font-semibold text-white">
                          {displayTitle}
                        </h2>
                      )}
                      {displaySeriesTitle && seriesSlug ? (
                        <Link
                          href={`/series/${seriesSlug}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onClose();
                          }}
                          title={
                            lang === 'en'
                              ? `View "${displaySeriesTitle}" series`
                              : `"${displaySeriesTitle}" 연작 보러가기`
                          }
                          className="group inline-flex items-center gap-1 rounded-full border border-neutral-700 bg-neutral-900 px-2.5 py-0.5 text-[11px] text-neutral-200 transition hover:border-neutral-400 hover:bg-neutral-800 hover:text-white"
                        >
                          <span>{displaySeriesTitle}</span>
                          <ArrowUpRight className="h-3 w-3 text-neutral-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
                        </Link>
                      ) : (
                        displaySeriesTitle && (
                          <span className="rounded-full border border-neutral-800 bg-neutral-900 px-2.5 py-0.5 text-[11px] text-neutral-300">
                            {displaySeriesTitle}
                          </span>
                        )
                      )}
                    </div>

                    {displayCaption && (
                      <p className="text-xs text-neutral-400">
                        {displayCaption}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-neutral-500">
                      {formattedDate && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formattedDate}
                        </span>
                      )}
                      {displayLocation && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {displayLocation}
                        </span>
                      )}
                      {displayTags.length > 0 && (
                        <span className="text-neutral-400">
                          {displayTags.map((tag) => `#${tag}`).join(' ')}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-0.5 text-left sm:text-right">
                    {(photo.camera_model || photo.lens_model) && (
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-200">
                        <Camera className="h-3.5 w-3.5 text-neutral-500" />
                        <span>
                          {[photo.camera_model, photo.lens_model]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </p>
                    )}
                    {exifSummary && (
                      <p className="font-mono text-[11px] text-neutral-400">
                        {exifSummary}
                      </p>
                    )}
                    <p className="pt-0.5 font-mono text-[10px] text-neutral-600">
                      © All rights reserved
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
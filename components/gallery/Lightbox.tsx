'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Info,
  MapPin,
  X,
} from 'lucide-react';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import type { PhotoWithSeries } from '@/types/photo';

interface LightboxProps {
  photos: PhotoWithSeries[];
  currentIndex: number | null;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export default function Lightbox({
  photos,
  currentIndex,
  onClose,
  onSelectIndex,
}: LightboxProps) {
  const [showInfo, setShowInfo] = useState(true);
  const photo = currentIndex !== null ? photos[currentIndex] ?? null : null;

  const hasPrev = currentIndex !== null && currentIndex > 0;
  const hasNext = currentIndex !== null && currentIndex < photos.length - 1;

  // 키보드 조작 (ESC, 좌우 화살표) 및 배경 스크롤 잠금
  useEffect(() => {
    if (currentIndex === null) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && currentIndex !== null && currentIndex > 0) {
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

  const formattedDate = photo ? formatDate(photo.taken_at) : null;

  return (
    <AnimatePresence>
      {photo && currentIndex !== null && (
        <motion.div
          key="lightbox-backdrop"
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-neutral-950/95 backdrop-blur-md"
        >
          {/* 상단 컨트롤 바 */}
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
                aria-label="닫기"
                className="rounded-full border border-neutral-800 p-2 text-neutral-300 transition hover:border-neutral-600 hover:bg-neutral-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 중앙 고화질 원본 비율 뷰어 */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 sm:px-14">
            {hasPrev && (
              <button
                type="button"
                aria-label="이전 사진"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectIndex(currentIndex - 1);
                }}
                className="absolute left-3 z-10 rounded-full border border-neutral-800 bg-neutral-900/80 p-2.5 text-neutral-200 transition hover:border-neutral-600 hover:bg-neutral-800 sm:left-5"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={photo.id}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] as const }}
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-full max-w-full items-center justify-center"
              >
                <img
                  src={getOptimizedImageUrl(photo.image_url, 2200)}
                  alt={photo.title ?? '포트폴리오 사진'}
                  className="max-h-[76vh] w-auto max-w-[92vw] rounded-sm object-contain shadow-2xl"
                />
              </motion.div>
            </AnimatePresence>

            {hasNext && (
              <button
                type="button"
                aria-label="다음 사진"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectIndex(currentIndex + 1);
                }}
                className="absolute right-3 z-10 rounded-full border border-neutral-800 bg-neutral-900/80 p-2.5 text-neutral-200 transition hover:border-neutral-600 hover:bg-neutral-800 sm:right-5"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* 하단 메타데이터 & EXIF 정보 바 */}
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
                      {photo.title && (
                        <h2 className="text-sm font-semibold text-white">
                          {photo.title}
                        </h2>
                      )}
                      {photo.series && (
                        <span className="rounded-full border border-neutral-800 bg-neutral-900 px-2.5 py-0.5 text-[11px] text-neutral-300">
                          {photo.series.title}
                        </span>
                      )}
                    </div>

                    {photo.caption && (
                      <p className="text-xs text-neutral-400">{photo.caption}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-neutral-500">
                      {formattedDate && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formattedDate}
                        </span>
                      )}
                      {photo.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {photo.location}
                        </span>
                      )}
                      {photo.tags.length > 0 && (
                        <span className="text-neutral-400">
                          {photo.tags.map((tag) => `#${tag}`).join(' ')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 오른쪽: 카메라 & 촬영 설정 EXIF */}
                  {(photo.camera_model || photo.lens_model || exifSummary) && (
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
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
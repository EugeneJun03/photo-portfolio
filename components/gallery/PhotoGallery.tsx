'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Upload } from 'lucide-react';
import FilterBar from '@/components/gallery/FilterBar';
import Lightbox from '@/components/gallery/Lightbox';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import type { PhotoFilters, PhotoWithSeries, Series } from '@/types/photo';

interface PhotoGalleryProps {
  photos: PhotoWithSeries[];
  seriesList: Series[];
}

export default function PhotoGallery({
  photos,
  seriesList,
}: PhotoGalleryProps) {
  const [filters, setFilters] = useState<PhotoFilters>({});
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [columnCount, setColumnCount] = useState(3);

  // 화면 너비에 따라 반응형 Masonry 열 개수 조절 (모바일 1열 / 태블릿 2열 / 데스크톱 3열)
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

  // 다중 교차 필터링
  const filteredPhotos = useMemo(() => {
    return photos.filter((photo) => {
      if (filters.category && photo.category !== filters.category) {
        return false;
      }
      if (filters.seriesId && photo.series_id !== filters.seriesId) {
        return false;
      }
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
    });
  }, [photos, filters]);

  // 가장 짧은 열부터 차례로 배치해 가로/세로/파노라마 사진의 균형을 맞춤
  const columns = useMemo(() => {
    const cols: Array<Array<{ photo: PhotoWithSeries; index: number }>> =
      Array.from({ length: columnCount }, () => []);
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

  function handleFilterChange(next: PhotoFilters) {
    setSelectedIndex(null);
    setFilters(next);
  }

  // 아직 업로드된 사진이 하나도 없을 때
  if (photos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-800 py-28 text-center">
        <p className="text-sm text-neutral-300">아직 업로드된 사진이 없습니다.</p>
        <p className="mt-1 text-xs text-neutral-500">
          관리자 페이지에서 첫 사진을 올려 포트폴리오를 시작해 보세요.
        </p>
        <Link
          href="/admin"
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200"
        >
          <Upload className="h-3.5 w-3.5" />
          사진 업로드하러 가기
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <FilterBar
        photos={photos}
        seriesList={seriesList}
        filters={filters}
        onChange={handleFilterChange}
        filteredCount={filteredPhotos.length}
      />

      {filteredPhotos.length === 0 ? (
        <div className="py-24 text-center">
          <p className="text-sm text-neutral-400">
            선택한 조건에 맞는 사진이 없습니다.
          </p>
          <button
            type="button"
            onClick={() => handleFilterChange({})}
            className="mt-4 rounded-full border border-neutral-700 px-4 py-1.5 text-xs text-neutral-200 transition hover:bg-neutral-900"
          >
            전체 사진 보기
          </button>
        </div>
      ) : (
        <div
          className="grid items-start gap-4 sm:gap-5"
          style={{
            gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
          }}
        >
          {columns.map((column, colIdx) => (
            <div key={colIdx} className="flex flex-col gap-4 sm:gap-5">
              <AnimatePresence mode="popLayout">
                {column.map(({ photo, index }) => {
                  const quickMeta = [
                    photo.camera_model,
                    photo.focal_length !== null ? `${photo.focal_length}mm` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <motion.figure
                      key={photo.id}
                      layout
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{
                        duration: 0.35,
                        ease: [0.22, 1, 0.36, 1] as const,
                      }}
                      onClick={() => setSelectedIndex(index)}
                      className="group relative cursor-zoom-in overflow-hidden rounded-lg bg-neutral-900"
                      style={{
                        aspectRatio:
                          photo.width > 0 && photo.height > 0
                            ? `${photo.width} / ${photo.height}`
                            : '4 / 3',
                      }}
                    >
                      <img
                        src={getOptimizedImageUrl(photo.image_url, 1200)}
                        alt={photo.title ?? '포트폴리오 사진'}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 ease-out group-hover:scale-[1.03]"
                      />

                      {/* 호버 시 하단에 은은하게 나타나는 제목 및 EXIF 요약 */}
                      <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                        {photo.title && (
                          <p className="truncate text-sm font-medium text-white">
                            {photo.title}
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
        onSelectIndex={setSelectedIndex}
      />
    </div>
  );
}
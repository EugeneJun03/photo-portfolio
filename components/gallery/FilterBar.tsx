'use client';

import { useMemo } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { getCategoryLabel, pickText } from '@/lib/i18n';
import {
  PHOTO_CATEGORIES,
  type PhotoFilters,
  type PhotoWithSeries,
  type Series,
} from '@/types/photo';

interface FilterBarProps {
  photos: PhotoWithSeries[];
  seriesList: Series[];
  filters: PhotoFilters;
  onChange: (next: PhotoFilters) => void;
  filteredCount: number;
}

export default function FilterBar({
  photos,
  seriesList,
  filters,
  onChange,
  filteredCount,
}: FilterBarProps) {
  const { lang } = useLanguage();

  const options = useMemo(() => {
    const yearSet = new Set<string>();
    const cameraSet = new Set<string>();
    const focalSet = new Set<number>();
    const categorySet = new Set<string>();

    for (const photo of photos) {
      if (photo.taken_at) {
        const year = new Date(photo.taken_at).getFullYear();
        if (!Number.isNaN(year)) yearSet.add(String(year));
      }
      if (photo.camera_model) cameraSet.add(photo.camera_model);
      if (photo.focal_length !== null) focalSet.add(photo.focal_length);
      if (photo.category) categorySet.add(photo.category);
    }

    return {
      years: Array.from(yearSet).sort((a, b) => Number(b) - Number(a)),
      cameras: Array.from(cameraSet).sort((a, b) => a.localeCompare(b)),
      focalLengths: Array.from(focalSet).sort((a, b) => a - b),
      categories: PHOTO_CATEGORIES.filter((cat) => categorySet.has(cat.value)),
    };
  }, [photos]);

  const hasActiveFilter = Boolean(
    filters.category ||
      filters.seriesId ||
      filters.year ||
      filters.cameraModel ||
      (filters.focalLength !== null && filters.focalLength !== undefined)
  );

  function updateFilter(patch: Partial<PhotoFilters>) {
    onChange({ ...filters, ...patch });
  }

  function resetFilters() {
    onChange({});
  }

  const selectClass =
    'rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs text-ink transition hover:border-line-strong focus:border-ink focus:outline-none';

  return (
    <section className="space-y-4 border-b border-line pb-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => updateFilter({ category: null })}
          className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
            !filters.category
              ? 'bg-ink text-canvas'
              : 'border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
          }`}
        >
          {lang === 'en' ? 'All' : '전체'}
        </button>

        {options.categories.map((cat) => {
          const active = filters.category === cat.value;
          return (
            <button
              key={cat.value}
              type="button"
              onClick={() =>
                updateFilter({ category: active ? null : cat.value })
              }
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-ink text-canvas'
                  : 'border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {getCategoryLabel(cat.value, cat.label, lang)}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 inline-flex items-center gap-1.5 text-xs text-ink-subtle">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {lang === 'en' ? 'Filter' : '필터'}
          </span>

          {options.years.length > 0 && (
            <select
              aria-label={lang === 'en' ? 'Filter by year' : '촬영 연도 필터'}
              value={filters.year ?? ''}
              onChange={(e) =>
                updateFilter({ year: e.target.value || null })
              }
              className={selectClass}
            >
              <option value="">
                {lang === 'en' ? 'All Years' : '모든 연도'}
              </option>
              {options.years.map((year) => (
                <option key={year} value={year}>
                  {lang === 'en' ? year : `${year}년`}
                </option>
              ))}
            </select>
          )}

          {seriesList.length > 0 && (
            <select
              aria-label={lang === 'en' ? 'Filter by series' : '연작 필터'}
              value={filters.seriesId ?? ''}
              onChange={(e) =>
                updateFilter({ seriesId: e.target.value || null })
              }
              className={selectClass}
            >
              <option value="">
                {lang === 'en' ? 'All Series' : '모든 연작'}
              </option>
              {seriesList.map((series) => (
                <option key={series.id} value={series.id}>
                  {pickText(lang, series.title, series.title_en)}
                </option>
              ))}
            </select>
          )}

          {options.cameras.length > 0 && (
            <select
              aria-label={
                lang === 'en' ? 'Filter by camera' : '카메라 모델 필터'
              }
              value={filters.cameraModel ?? ''}
              onChange={(e) =>
                updateFilter({ cameraModel: e.target.value || null })
              }
              className={selectClass}
            >
              <option value="">
                {lang === 'en' ? 'All Cameras' : '모든 카메라'}
              </option>
              {options.cameras.map((camera) => (
                <option key={camera} value={camera}>
                  {camera}
                </option>
              ))}
            </select>
          )}

          {options.focalLengths.length > 0 && (
            <select
              aria-label={
                lang === 'en'
                  ? 'Filter by focal length'
                  : '렌즈 초점거리 필터'
              }
              value={
                filters.focalLength !== null &&
                filters.focalLength !== undefined
                  ? String(filters.focalLength)
                  : ''
              }
              onChange={(e) =>
                updateFilter({
                  focalLength: e.target.value ? Number(e.target.value) : null,
                })
              }
              className={selectClass}
            >
              <option value="">
                {lang === 'en' ? 'All Focal Lengths' : '모든 화각 (mm)'}
              </option>
              {options.focalLengths.map((mm) => (
                <option key={mm} value={mm}>
                  {mm}mm
                </option>
              ))}
            </select>
          )}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              aria-label={lang === 'en' ? 'Reset filters' : '필터 초기화'}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-ink-muted transition hover:bg-surface-muted hover:text-ink"
            >
              <RotateCcw className="h-3 w-3" />
              {lang === 'en' ? 'Reset' : '초기화'}
            </button>
          )}
        </div>

        <p className="text-xs text-ink-muted">
          {lang === 'en' ? (
            <>
              <strong className="font-semibold text-ink">
                {filteredCount}
              </strong>{' '}
              {filteredCount === 1 ? 'photo' : 'photos'}
            </>
          ) : (
            <>
              총{' '}
              <strong className="font-semibold text-ink">{filteredCount}</strong>
              장
            </>
          )}
        </p>
      </div>
    </section>
  );
}
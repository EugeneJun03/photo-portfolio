import Link from 'next/link';
import { ArrowUpRight, Layers, Upload } from 'lucide-react';
import Header from '@/components/layout/Header';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import { supabase } from '@/lib/supabase';
import type { Series } from '@/types/photo';

export const dynamic = 'force-dynamic';

interface SeriesSummary {
  count: number;
  fallbackCover: string | null;
  minYear: number | null;
  maxYear: number | null;
}

export default async function SeriesListPage() {
  const [seriesResult, photosResult] = await Promise.all([
    supabase
      .from('series')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
    supabase
      .from('photos')
      .select('series_id, image_url, taken_at')
      .not('series_id', 'is', null)
      .order('sort_order', { ascending: true })
      .order('taken_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
  ]);

  const seriesList: Series[] = (seriesResult.data ?? []) as Series[];
  const summaryMap = new Map<string, SeriesSummary>();

  for (const row of photosResult.data ?? []) {
    const seriesId = row.series_id as string | null;
    if (!seriesId) continue;

    const current = summaryMap.get(seriesId) ?? {
      count: 0,
      fallbackCover: null,
      minYear: null,
      maxYear: null,
    };

    current.count += 1;
    if (!current.fallbackCover && typeof row.image_url === 'string') {
      current.fallbackCover = row.image_url;
    }

    if (typeof row.taken_at === 'string') {
      const year = new Date(row.taken_at).getFullYear();
      if (!Number.isNaN(year)) {
        current.minYear =
          current.minYear === null ? year : Math.min(current.minYear, year);
        current.maxYear =
          current.maxYear === null ? year : Math.max(current.maxYear, year);
      }
    }

    summaryMap.set(seriesId, current);
  }

  return (
    <div className="min-h-screen bg-neutral-950">
      <Header />

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <section className="mb-10 border-b border-neutral-900 pb-8">
          <p className="text-[11px] font-medium tracking-[0.22em] text-neutral-500 uppercase">
            Curated Stories
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Series
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-400">
            하나의 주제와 시간의 흐름을 따라 묶어낸 사진 연작입니다.
          </p>
        </section>

        {seriesList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-800 py-28 text-center">
            <Layers className="mb-3 h-7 w-7 text-neutral-600" />
            <p className="text-sm text-neutral-300">
              아직 등록된 연작(Series)이 없습니다.
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              관리자 페이지에서 연작을 추가하고 사진을 묶어 보세요.
            </p>
            <Link
              href="/admin"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200"
            >
              <Upload className="h-3.5 w-3.5" />
              연작 만들러 가기
            </Link>
          </div>
        ) : (
          <div className="grid gap-8 md:grid-cols-2 lg:gap-10">
            {seriesList.map((series, index) => {
              const summary = summaryMap.get(series.id);
              const coverUrl = series.cover_image_url ?? summary?.fallbackCover ?? null;
              const photoCount = summary?.count ?? 0;
              const yearLabel =
                summary?.minYear && summary?.maxYear
                  ? summary.minYear === summary.maxYear
                    ? `${summary.minYear}`
                    : `${summary.minYear} — ${summary.maxYear}`
                  : null;

              return (
                <Link
                  key={series.id}
                  href={`/series/${series.slug}`}
                  className="group block space-y-4"
                >
                  <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-neutral-900">
                    {coverUrl ? (
                      <img
                        src={getOptimizedImageUrl(coverUrl, 1400)}
                        alt={series.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-neutral-600">
                        대표 사진 없음
                      </div>
                    )}

                    <span className="absolute top-3 left-3 rounded-full bg-neutral-950/75 px-2.5 py-1 font-mono text-[11px] text-neutral-300 backdrop-blur-sm">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4 px-0.5">
                    <div className="space-y-1.5">
                      <h2 className="text-lg font-semibold text-neutral-100 transition group-hover:text-white">
                        {series.title}
                      </h2>
                      {series.description && (
                        <p className="line-clamp-2 text-sm leading-relaxed text-neutral-400">
                          {series.description}
                        </p>
                      )}
                      <div className="flex items-center gap-3 pt-1 font-mono text-xs text-neutral-500">
                        <span>{photoCount} Photos</span>
                        {yearLabel && (
                          <>
                            <span>·</span>
                            <span>{yearLabel}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <span className="mt-1 rounded-full border border-neutral-800 p-2 text-neutral-400 transition group-hover:border-neutral-500 group-hover:text-white">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
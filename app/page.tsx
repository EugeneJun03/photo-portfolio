import Header from '@/components/layout/Header';
import PhotoGallery from '@/components/gallery/PhotoGallery';
import { supabase } from '@/lib/supabase';
import type { PhotoWithSeries, Series } from '@/types/photo';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [photosResult, seriesResult] = await Promise.all([
    supabase
      .from('photos')
      .select('*, series:series_id (id, title, slug)')
      .order('taken_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('series')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
  ]);

  const photos: PhotoWithSeries[] = (photosResult.data ?? []).map((row) => ({
    ...row,
    series: Array.isArray(row.series)
      ? (row.series[0] ?? null)
      : (row.series ?? null),
  }));

  const seriesList: Series[] = (seriesResult.data ?? []) as Series[];

  return (
    <div className="min-h-screen bg-neutral-950">
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <PhotoGallery photos={photos} seriesList={seriesList} />
      </main>
    </div>
  );
}
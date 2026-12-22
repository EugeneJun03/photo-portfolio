import { notFound } from 'next/navigation';
import Header from '@/components/layout/Header';
import SeriesEditorialView from '@/components/gallery/SeriesEditorialView';
import { supabase } from '@/lib/supabase';
import type { Photo, PhotoWithSeries, Series } from '@/types/photo';

export const dynamic = 'force-dynamic';

interface SeriesDetailPageProps {
  params: Promise<{ slug: string }>;
}

export default async function SeriesDetailPage({
  params,
}: SeriesDetailPageProps) {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);

  const { data: allSeriesData } = await supabase
    .from('series')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  const allSeries: Series[] = (allSeriesData ?? []) as Series[];
  const currentIndex = allSeries.findIndex((item) => item.slug === decodedSlug);

  if (currentIndex === -1) {
    notFound();
  }

  const series = allSeries[currentIndex];
  const prevSeries =
    currentIndex > 0
      ? {
          title: allSeries[currentIndex - 1].title,
          slug: allSeries[currentIndex - 1].slug,
        }
      : null;
  const nextSeries =
    currentIndex < allSeries.length - 1
      ? {
          title: allSeries[currentIndex + 1].title,
          slug: allSeries[currentIndex + 1].slug,
        }
      : null;

  const { data: photosData } = await supabase
    .from('photos')
    .select('*')
    .eq('series_id', series.id)
    .order('sort_order', { ascending: true })
    .order('taken_at', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true });

  const photos: PhotoWithSeries[] = ((photosData ?? []) as Photo[]).map(
    (photo) => ({
      ...photo,
      series: {
        id: series.id,
        title: series.title,
        slug: series.slug,
      },
    })
  );

  return (
    <div className="min-h-screen bg-canvas text-ink transition-colors duration-300">
      <Header />
      <SeriesEditorialView
        series={series}
        photos={photos}
        prevSeries={prevSeries}
        nextSeries={nextSeries}
      />
    </div>
  );
}
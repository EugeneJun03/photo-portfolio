import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Header from '@/components/layout/Header';
import SeriesEditorialView from '@/components/gallery/SeriesEditorialView';
import { buildPortfolioMetadata } from '@/lib/seo';
import { supabase } from '@/lib/supabase';
import type { Photo, PhotoWithSeries, Series } from '@/types/photo';

export const dynamic = 'force-dynamic';

interface SeriesDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: SeriesDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);

  const { data: series } = await supabase
    .from('series')
    .select('*')
    .eq('slug', decodedSlug)
    .maybeSingle();

  if (!series) {
    return buildPortfolioMetadata({
      title: 'Series',
      path: `/series/${slug}`,
    });
  }

  let coverUrl: string | null = series.cover_image_url ?? null;

  if (!coverUrl) {
    const { data: firstPhoto } = await supabase
      .from('photos')
      .select('image_url')
      .eq('series_id', series.id)
      .order('sort_order', { ascending: true })
      .order('taken_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    coverUrl = firstPhoto?.image_url ?? null;
  }

  return buildPortfolioMetadata({
    title: series.title,
    description: series.description,
    path: `/series/${series.slug}`,
    imageUrl: coverUrl,
    imageAlt: series.title,
  });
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
          title_en: allSeries[currentIndex - 1].title_en ?? null,
          slug: allSeries[currentIndex - 1].slug,
        }
      : null;
  const nextSeries =
    currentIndex < allSeries.length - 1
      ? {
          title: allSeries[currentIndex + 1].title,
          title_en: allSeries[currentIndex + 1].title_en ?? null,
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
        title_en: series.title_en ?? null,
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
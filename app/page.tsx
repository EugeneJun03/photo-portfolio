import type { Metadata } from 'next';
import Header from '@/components/layout/Header';
import PhotoGallery from '@/components/gallery/PhotoGallery';
import { normalizeHeroRatio } from '@/lib/heroCrop';
import { buildPortfolioMetadata } from '@/lib/seo';
import { supabase } from '@/lib/supabase';
import type { PhotoWithSeries, Series } from '@/types/photo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return buildPortfolioMetadata({ path: '/' });
}

export default async function HomePage() {
  const [photosResult, seriesResult, profileResult] = await Promise.all([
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
    supabase
      .from('site_profile')
      .select('hero_card_ratio')
      .eq('id', 1)
      .maybeSingle(),
  ]);

  const photos: PhotoWithSeries[] = (photosResult.data ?? []).map((row) => ({
    ...row,
    series: Array.isArray(row.series)
      ? (row.series[0] ?? null)
      : (row.series ?? null),
  }));

  const seriesList: Series[] = (seriesResult.data ?? []) as Series[];
  const heroCardRatio = normalizeHeroRatio(
    profileResult.data?.hero_card_ratio
  );

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Header />
      <main className="w-full overflow-x-clip">
        <PhotoGallery
          photos={photos}
          seriesList={seriesList}
          heroCardRatio={heroCardRatio}
        />
      </main>
    </div>
  );
}
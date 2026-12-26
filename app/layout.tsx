import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Inter, Noto_Sans_KR } from 'next/font/google';
import Footer from '@/components/layout/Footer';
import { LanguageProvider } from '@/components/layout/LanguageProvider';
import PhotoProtection from '@/components/layout/PhotoProtection';
import SmoothScroll from '@/components/layout/SmoothScroll';
import ThemeProvider from '@/components/layout/ThemeProvider';
import { buildPortfolioMetadata } from '@/lib/seo';
import './globals.css';
import SiteAnalytics from '@/components/layout/SiteAnalytics';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const notoSansKr = Noto_Sans_KR({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-sans-kr',
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export async function generateMetadata(): Promise<Metadata> {
  return buildPortfolioMetadata();
}

const themeInitScript = `
  try {
    var saved = localStorage.getItem('portfolio-theme');
    var mode = (saved === 'light' || saved === 'dark') ? saved : 'dark';
    document.documentElement.setAttribute('data-theme', mode);
  } catch (e) {}
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      suppressHydrationWarning
      className={`${inter.variable} ${notoSansKr.variable} ${cormorant.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased selection:bg-ink selection:text-canvas">
        <ThemeProvider>
          <LanguageProvider>
            <SmoothScroll>
              <PhotoProtection />
              {children}
              <Footer />
            </SmoothScroll>
          </LanguageProvider>
        </ThemeProvider>
        <SiteAnalytics />
      </body>
    </html>
  );
}
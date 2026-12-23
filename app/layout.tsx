import type { Metadata } from 'next';
import { Cormorant_Garamond, Inter, Noto_Sans_KR } from 'next/font/google';
import Footer from '@/components/layout/Footer';
import PhotoProtection from '@/components/layout/PhotoProtection';
import SmoothScroll from '@/components/layout/SmoothScroll';
import ThemeProvider from '@/components/layout/ThemeProvider';
import './globals.css';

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

export const metadata: Metadata = {
  title: 'Photo Archive — Photography Portfolio',
  description: '원본 비율과 빛을 그대로 기록하는 사진 아카이브',
};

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
          <SmoothScroll>
            <PhotoProtection />
            {children}
            <Footer />
          </SmoothScroll>
        </ThemeProvider>
      </body>
    </html>
  );
}
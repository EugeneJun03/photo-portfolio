import type { Metadata } from 'next';
import { Inter, Noto_Sans_KR } from 'next/font/google';
import SmoothScroll from '@/components/layout/SmoothScroll';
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

export const metadata: Metadata = {
  title: 'Photo Archive — Photography Portfolio',
  description: '원본 비율과 빛을 그대로 기록하는 사진 아카이브',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`${inter.variable} ${notoSansKr.variable}`}>
      <body className="min-h-screen bg-neutral-950 font-sans text-neutral-100 antialiased selection:bg-white selection:text-neutral-950">
        <SmoothScroll>{children}</SmoothScroll>
      </body>
    </html>
  );
}
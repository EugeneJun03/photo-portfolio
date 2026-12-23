'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Mail } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface FooterProfile {
  name: string;
  instagramHandle: string;
  instagramUrl: string;
  email: string;
}

const DEFAULT_FOOTER_PROFILE: FooterProfile = {
  name: 'Eugene',
  instagramHandle: '',
  instagramUrl: '',
  email: '',
};

export default function Footer() {
  const pathname = usePathname();
  const [year, setYear] = useState(2026);
  const [profile, setProfile] = useState(DEFAULT_FOOTER_PROFILE);

  useEffect(() => {
    setYear(new Date().getFullYear());

    let ignore = false;

    async function loadFooterProfile() {
      const { data } = await supabase
        .from('site_profile')
        .select('name, instagram_handle, instagram_url, email')
        .eq('id', 1)
        .maybeSingle();

      if (ignore || !data) return;

      const rawName = String(data.name ?? '').trim();
      const rawHandle = String(data.instagram_handle ?? '').trim();
      const rawUrl = String(data.instagram_url ?? '').trim();
      const rawEmail = String(data.email ?? '').trim();

      const isPlaceholderInsta =
        rawHandle === '@your_instagram_id' ||
        rawUrl.includes('your_instagram_id');
      const isPlaceholderEmail = rawEmail === 'hello@example.com';

      const resolvedUrl = isPlaceholderInsta
        ? ''
        : rawUrl ||
          (rawHandle
            ? `https://instagram.com/${rawHandle.replace(/^@/, '')}`
            : '');

      setProfile({
        name: rawName || 'Eugene',
        instagramHandle: isPlaceholderInsta ? '' : rawHandle,
        instagramUrl: resolvedUrl,
        email: isPlaceholderEmail ? '' : rawEmail,
      });
    }

    void loadFooterProfile();
    return () => {
      ignore = true;
    };
  }, []);

  if (pathname.startsWith('/admin')) {
    return null;
  }

  return (
    <footer className="border-t border-line bg-canvas text-ink transition-colors duration-300">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
        <div className="space-y-2">
          <p className="font-mono text-xs tracking-wider text-ink">
            © {year} {profile.name}. All rights reserved.
          </p>
          <p className="max-w-2xl text-xs leading-relaxed text-ink-subtle">
            이 아카이브의 모든 사진과 콘텐츠는 저작권법의 보호를 받습니다.
            저작권자의 사전 서면 동의 없는 무단 복제, 캡처, 재배포, 상업적 이용
            및 AI 학습 데이터 활용을 금합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-muted">
          <Link href="/" className="transition hover:text-ink">
            Gallery
          </Link>
          <Link href="/series" className="transition hover:text-ink">
            Series
          </Link>
          <Link href="/about" className="transition hover:text-ink">
            About
          </Link>

          {profile.instagramUrl && (
            <a
              href={profile.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition hover:text-ink"
            >
              <span>Instagram</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          )}

          {profile.email && (
            <a
              href={`mailto:${profile.email}`}
              className="inline-flex items-center gap-1 transition hover:text-ink"
            >
              <Mail className="h-3 w-3" />
              <span>Contact</span>
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
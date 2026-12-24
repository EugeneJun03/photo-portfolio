'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Moon, Settings, Sun } from 'lucide-react';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { useTheme } from '@/components/layout/ThemeProvider';
import { supabase } from '@/lib/supabase';

const NAV_ITEMS = [
  { href: '/', label: 'Gallery' },
  { href: '/series', label: 'Series' },
  { href: '/about', label: 'About' },
];

export default function Header() {
  const pathname = usePathname();
  const { theme, mounted, toggleTheme } = useTheme();
  const { lang, toggleLang } = useLanguage();
  const [isAdmin, setIsAdmin] = useState(false);
  const [brandTitle, setBrandTitle] = useState('EUGENE');
  const [brandSubtitle, setBrandSubtitle] = useState('ARCHIVE');

  const loadBrand = useCallback(async () => {
    const { data } = await supabase
      .from('site_profile')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (!data) return;

    const rawTitle = String(data.brand_title ?? data.name ?? 'EUGENE').trim();
    const hasSubtitleCol = Object.prototype.hasOwnProperty.call(
      data,
      'brand_subtitle'
    );
    const rawSubtitle = hasSubtitleCol
      ? String(data.brand_subtitle ?? '').trim()
      : 'ARCHIVE';

    setBrandTitle(rawTitle || 'EUGENE');
    setBrandSubtitle(rawSubtitle);
  }, []);

  useEffect(() => {
    let ignore = false;

    supabase.auth.getSession().then(({ data }) => {
      if (ignore) return;
      setIsAdmin(Boolean(data.session));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setIsAdmin(Boolean(nextSession));
    });

    void loadBrand();

    function handleProfileUpdated() {
      void loadBrand();
    }

    window.addEventListener('site-profile-updated', handleProfileUpdated);

    return () => {
      ignore = true;
      subscription.unsubscribe();
      window.removeEventListener('site-profile-updated', handleProfileUpdated);
    };
  }, [loadBrand]);

  return (
    <header className="sticky top-0 z-30 w-full border-b border-line bg-canvas/85 backdrop-blur-md transition-colors duration-300">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label={
            lang === 'en' ? `${brandTitle} Home` : `${brandTitle} 홈으로 이동`
          }
          className="group inline-flex min-w-0 items-center gap-2 text-ink transition sm:gap-2.5"
        >
          <span className="relative flex h-5 w-5 shrink-0 items-center justify-center text-ink sm:h-6 sm:w-6">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="h-[18px] w-[18px] overflow-visible sm:h-[21px] sm:w-[21px]"
            >
              <path
                d="M3 8.5V3H8.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="square"
                className="transition-transform duration-300 ease-out group-hover:translate-x-[1.6px] group-hover:translate-y-[1.6px]"
              />
              <path
                d="M15.5 3H21V8.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="square"
                className="transition-transform duration-300 ease-out group-hover:-translate-x-[1.6px] group-hover:translate-y-[1.6px]"
              />
              <path
                d="M3 15.5V21H8.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="square"
                className="transition-transform duration-300 ease-out group-hover:translate-x-[1.6px] group-hover:-translate-y-[1.6px]"
              />
              <path
                d="M15.5 21H21V15.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="square"
                className="transition-transform duration-300 ease-out group-hover:-translate-x-[1.6px] group-hover:-translate-y-[1.6px]"
              />
              <circle
                cx="12"
                cy="12"
                r="1.5"
                fill="currentColor"
                className="origin-center [transform-box:fill-box] transition-transform duration-300 ease-out group-hover:scale-125"
              />
            </svg>
          </span>

          <span className="inline-flex min-w-0 items-baseline gap-1.5">
            <span className="truncate text-xs font-semibold tracking-[0.16em] text-ink uppercase sm:text-[13px] sm:tracking-[0.22em]">
              {brandTitle}
            </span>
            {brandSubtitle && (
              <span className="hidden items-baseline gap-1.5 sm:inline-flex">
                <span className="font-mono text-xs text-ink-subtle transition-transform duration-300 group-hover:translate-x-0.5">
                  /
                </span>
                <span className="font-mono text-[11px] tracking-[0.2em] text-ink-muted uppercase transition-colors duration-300 group-hover:text-ink">
                  {brandSubtitle}
                </span>
              </span>
            )}
          </span>
        </Link>

        <nav className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex h-8 shrink-0 items-center justify-center rounded-full px-2 text-[11px] font-medium whitespace-nowrap leading-none transition sm:px-3 sm:text-xs ${
                  isActive
                    ? 'bg-ink text-canvas'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          {/* 한/영 언어 스위치 (모바일: 32x32 정원형 버튼 / 데스크톱: KO / EN 캡슐) */}
          <button
            type="button"
            onClick={toggleLang}
            aria-label={lang === 'ko' ? 'Switch to English' : '한국어로 전환'}
            title={lang === 'ko' ? 'Switch to English' : '한국어로 전환'}
            className="ml-0.5 inline-flex h-8 w-8 shrink-0 appearance-none items-center justify-center rounded-full border border-line bg-surface p-0 font-mono text-[10px] font-semibold tracking-wider leading-none text-ink-muted transition hover:border-line-strong hover:text-ink sm:ml-1 sm:w-auto sm:px-2.5"
          >
            <span className="sm:hidden">{lang === 'en' ? 'KO' : 'EN'}</span>
            <span className="hidden items-center sm:inline-flex">
              <span
                className={
                  lang === 'ko' ? 'font-bold text-ink' : 'text-ink-subtle'
                }
              >
                KO
              </span>
              <span className="mx-1 text-line-strong">/</span>
              <span
                className={
                  lang === 'en' ? 'font-bold text-ink' : 'text-ink-subtle'
                }
              >
                EN
              </span>
            </span>
          </button>

          {/* 다크/라이트 테마 스위치 */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              lang === 'en' ? 'Toggle color theme' : '다크/라이트 테마 전환'
            }
            title={
              mounted
                ? theme === 'dark'
                  ? lang === 'en'
                    ? 'Switch to light mode'
                    : '라이트 모드로 전환'
                  : lang === 'en'
                  ? 'Switch to dark mode'
                  : '다크 모드로 전환'
                : 'Theme'
            }
            className="ml-0.5 inline-flex h-8 w-8 shrink-0 appearance-none items-center justify-center rounded-full border border-line bg-surface p-0 leading-none text-ink-muted transition hover:border-line-strong hover:text-ink"
          >
            {mounted && theme === 'light' ? (
              <Moon className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Sun className="h-3.5 w-3.5 shrink-0" />
            )}
          </button>

          {isAdmin && (
            <Link
              href="/admin"
              title={lang === 'en' ? 'Admin Studio' : '관리자 페이지'}
              className="relative ml-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-full border border-line bg-surface p-0 text-xs font-medium leading-none text-ink transition hover:border-line-strong sm:w-auto sm:px-3"
            >
              <span className="absolute top-0 right-0 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-canvas sm:static sm:h-1.5 sm:w-1.5 sm:ring-0" />
              <Settings className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
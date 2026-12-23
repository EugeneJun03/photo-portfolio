'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Moon, Settings, Sun } from 'lucide-react';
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
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md transition-colors duration-300">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label={`${brandTitle} 홈으로 이동`}
          className="group inline-flex items-center gap-2.5 text-ink transition"
        >
          {/* 뷰파인더 초점 프레임 심볼 (호버 시 4모서리 초점 수축 모션) */}
          <span className="relative flex h-6 w-6 items-center justify-center text-ink">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="h-[21px] w-[21px] overflow-visible"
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

          {/* 브랜드 타이틀 / 서브타이틀 워드마크 */}
          <span className="inline-flex items-baseline gap-1.5">
            <span className="text-[13px] font-semibold tracking-[0.22em] text-ink uppercase">
              {brandTitle}
            </span>
            {brandSubtitle && (
              <>
                <span className="font-mono text-xs text-ink-subtle transition-transform duration-300 group-hover:translate-x-0.5">
                  /
                </span>
                <span className="font-mono text-[11px] tracking-[0.2em] text-ink-muted uppercase transition-colors duration-300 group-hover:text-ink">
                  {brandSubtitle}
                </span>
              </>
            )}
          </span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-ink text-canvas'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="다크/라이트 테마 전환"
            title={
              mounted
                ? theme === 'dark'
                  ? '라이트 모드로 전환'
                  : '다크 모드로 전환'
                : '테마 전환'
            }
            className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-muted transition hover:border-line-strong hover:text-ink"
          >
            {mounted && theme === 'light' ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>

          {isAdmin && (
            <Link
              href="/admin"
              title="관리자 페이지"
              className="ml-0.5 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:border-line-strong"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <Settings className="h-3.5 w-3.5 text-ink-muted" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
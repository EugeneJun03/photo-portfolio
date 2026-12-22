'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera, Moon, Settings, Sun } from 'lucide-react';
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

    return () => {
      ignore = true;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md transition-colors duration-300">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.2em] text-ink uppercase transition hover:opacity-80"
        >
          <Camera className="h-4 w-4 text-ink-muted" />
          <span>ARCHIVE</span>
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
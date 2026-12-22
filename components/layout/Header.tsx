'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera, Moon, Sun, Upload } from 'lucide-react';
import { useTheme } from '@/components/layout/ThemeProvider';

const NAV_ITEMS = [
  { href: '/', label: 'Gallery' },
  { href: '/series', label: 'Series' },
  { href: '/about', label: 'About' },
];

export default function Header() {
  const pathname = usePathname();
  const { theme, mounted, toggleTheme } = useTheme();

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

          <Link
            href="/admin"
            title="사진 업로드"
            className="ml-0.5 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-ink-muted transition hover:border-line-strong hover:text-ink"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Upload</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
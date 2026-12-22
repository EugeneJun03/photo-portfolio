'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera, Upload } from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Gallery' },
  { href: '/series', label: 'Series' },
  { href: '/about', label: 'About' },
];

export default function Header() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-neutral-900 bg-neutral-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.18em] text-neutral-100 uppercase transition hover:text-white"
        >
          <Camera className="h-4 w-4 text-neutral-400" />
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
                    ? 'bg-neutral-100 text-neutral-950'
                    : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100'
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <Link
            href="/admin"
            title="사진 업로드"
            className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-neutral-800 px-3 py-1.5 text-xs text-neutral-400 transition hover:border-neutral-600 hover:text-neutral-100"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Upload</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
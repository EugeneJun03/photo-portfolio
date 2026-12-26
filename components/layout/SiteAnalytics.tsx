'use client';

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/react';

export default function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event: BeforeSendEvent) => {
        try {
          const url = new URL(event.url);

          // 1) 내 브라우저 제외 스위치 (?ignore_me=1 접속 시 브라우저에 기억)
          if (typeof window !== 'undefined') {
            if (url.searchParams.get('ignore_me') === '1') {
              window.localStorage.setItem('va-disable', '1');
            } else if (url.searchParams.get('ignore_me') === '0') {
              window.localStorage.removeItem('va-disable');
            }

            if (window.localStorage.getItem('va-disable') === '1') {
              return null;
            }
          }

          // 2) 관리자 페이지(/admin) 작업은 방문 통계에서 제외
          if (url.pathname.startsWith('/admin')) {
            return null;
          }
        } catch {
          return event;
        }

        return event;
      }}
    />
  );
}
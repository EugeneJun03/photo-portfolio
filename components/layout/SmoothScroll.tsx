'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from 'react';
import Lenis from 'lenis';

interface ScrollToElementOptions {
  offset?: number;
  duration?: number;
  onComplete?: () => void;
}

interface SmoothScrollContextValue {
  scrollToElement: (
    target: HTMLElement,
    options?: ScrollToElementOptions
  ) => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  scrollToElement: (target, options) => {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (options?.onComplete) {
      window.setTimeout(options.onComplete, 700);
    }
  },
});

export function useSmoothScroll() {
  return useContext(SmoothScrollContext);
}

export default function SmoothScroll({
  children,
}: {
  children: React.ReactNode;
}) {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenisRef.current = lenis;
    let rafId = 0;

    function raf(time: number) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }

    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const scrollToElement = useCallback(
    (target: HTMLElement, options?: ScrollToElementOptions) => {
      const durationSec = options?.duration ?? 1.05;
      let finished = false;

      const finish = () => {
        if (finished) return;
        finished = true;
        options?.onComplete?.();
      };

      const rect = target.getBoundingClientRect();
      const centerOffset =
        options?.offset ??
        Math.round(-(window.innerHeight / 2) + rect.height / 2);

      const lenis = lenisRef.current;
      if (lenis) {
        lenis.scrollTo(target, {
          offset: centerOffset,
          duration: durationSec,
          easing: (t: number) => 1 - Math.pow(1 - t, 4),
          onComplete: () => finish(),
        });
        window.setTimeout(finish, Math.round(durationSec * 1000) + 140);
      } else {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(finish, 750);
      }
    },
    []
  );

  return (
    <SmoothScrollContext.Provider value={{ scrollToElement }}>
      {children}
    </SmoothScrollContext.Provider>
  );
}
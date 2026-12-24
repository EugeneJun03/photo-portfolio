'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { Language } from '@/lib/i18n';

interface LanguageContextValue {
  lang: Language;
  mounted: boolean;
  setLang: (next: Language) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'ko',
  mounted: false,
  setLang: () => {},
  toggleLang: () => {},
});

const STORAGE_KEY = 'portfolio-lang';

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState('ko' as Language);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    let initial: Language = 'ko';

    try {
      const params = new URLSearchParams(window.location.search);
      const urlLang = params.get('lang')?.toLowerCase();

      if (urlLang === 'en' || urlLang === 'ko') {
        initial = urlLang;
        localStorage.setItem(STORAGE_KEY, initial);
      } else {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'en' || saved === 'ko') {
          initial = saved;
        }
      }
    } catch {
      initial = 'ko';
    }

    setLangState(initial);
    document.documentElement.lang = initial;
    setMounted(true);
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    document.documentElement.lang = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 브라우저 스토리지 제한 환경 무시
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: Language = prev === 'ko' ? 'en' : 'ko';
      document.documentElement.lang = next;
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // 브라우저 스토리지 제한 환경 무시
      }
      return next;
    });
  }, []);

  return (
    <LanguageContext.Provider value={{ lang, mounted, setLang, toggleLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
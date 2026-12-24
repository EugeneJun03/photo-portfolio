'use client';

import { useLanguage } from '@/components/layout/LanguageProvider';
import { pickText } from '@/lib/i18n';

export default function LocalizedText({
  ko,
  en,
}: {
  ko: string | null | undefined;
  en?: string | null | undefined;
}) {
  const { lang } = useLanguage();
  return <>{pickText(lang, ko, en)}</>;
}
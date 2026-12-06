import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { LOGO_DATA_URL, LOGO_EN_DATA_URL } from '../assets/logoDataUrl';

export type Language = 'cs' | 'en';

export const LANGUAGE_STORAGE_KEY = 'horsky-zapisnik-lang';

export function getStoredLanguage(): Language {
  if (typeof window === 'undefined') return 'cs';
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'en' || saved === 'cs') return saved;
  } catch {
    // ignore storage access errors
  }
  return 'cs';
}

export function saveStoredLanguage(lang: Language): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // ignore storage access errors
  }
}

export function pickLang<T>(cs: T, en: T, lang: Language = getStoredLanguage()): T {
  return lang === 'en' ? en : cs;
}

export function getBrandLogoDataUrl(lang: Language = getStoredLanguage()): string {
  return lang === 'en' ? LOGO_EN_DATA_URL : LOGO_DATA_URL;
}

export function getBrandBannerUrl(lang: Language = getStoredLanguage()): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return lang === 'en'
    ? `${normalizedBase}assets/aistudio/mountain_journal_logo_en.jpg`
    : `${normalizedBase}assets/aistudio/Gemini_Generated_Image_sdhf1zsdhf1zsdhf_fd6937b9.jpg`;
}

export function applyDocumentLanguageMeta(lang: Language): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title =
    lang === 'en'
      ? 'Mountain Journal & Trail Archive'
      : 'Horský zápisník a Archív tras';

  const appleTitle = document.querySelector<HTMLMetaElement>(
    'meta[name="apple-mobile-web-app-title"]'
  );
  if (appleTitle) {
    appleTitle.content = lang === 'en' ? 'Mountain Journal' : 'Zápisník';
  }

  const iconUrl = getBrandLogoDataUrl(lang);
  const iconLinks = document.querySelectorAll<HTMLLinkElement>(
    'link[rel="icon"], link[rel="shortcut icon"]'
  );
  iconLinks.forEach((link) => {
    if (link.type !== 'image/svg+xml') {
      link.href = iconUrl;
    }
  });
}

interface LanguageContextValue {
  lang: Language;
  isEn: boolean;
  locale: 'cs-CZ' | 'en-US';
  setLang: (next: Language) => void;
  toggleLang: () => void;
  t: <T = string>(cs: T, en: T) => T;
  brandName: string;
  brandFullName: string;
  brandSubtitle: string;
  logoDataUrl: string;
  logoBannerUrl: string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => getStoredLanguage());

  const setLang = (next: Language) => {
    saveStoredLanguage(next);
    applyDocumentLanguageMeta(next);
    setLangState(next);
  };

  const toggleLang = () => {
    setLang(lang === 'cs' ? 'en' : 'cs');
  };

  useEffect(() => {
    applyDocumentLanguageMeta(lang);
  }, [lang]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      isEn: lang === 'en',
      locale: lang === 'en' ? 'en-US' : 'cs-CZ',
      setLang,
      toggleLang,
      t: <T = string,>(cs: T, en: T): T => (lang === 'en' ? en : cs),
      brandName: lang === 'en' ? 'Mountain Journal' : 'Horský zápisník',
      brandFullName:
        lang === 'en'
          ? 'Mountain Journal & Trail Archive'
          : 'Horský zápisník a Archív tras',
      brandSubtitle:
        lang === 'en'
          ? 'Hiking Trails & Mountain Archive'
          : 'Archív turistických tras a výšlapů',
      logoDataUrl: getBrandLogoDataUrl(lang),
      logoBannerUrl: getBrandBannerUrl(lang),
    }),
    [lang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    const lang = getStoredLanguage();
    return {
      lang,
      isEn: lang === 'en',
      locale: lang === 'en' ? 'en-US' : 'cs-CZ',
      setLang: (next: Language) => {
        saveStoredLanguage(next);
        applyDocumentLanguageMeta(next);
      },
      toggleLang: () => {
        const next: Language = getStoredLanguage() === 'cs' ? 'en' : 'cs';
        saveStoredLanguage(next);
        applyDocumentLanguageMeta(next);
      },
      t: <T = string,>(cs: T, en: T): T => (lang === 'en' ? en : cs),
      brandName: lang === 'en' ? 'Mountain Journal' : 'Horský zápisník',
      brandFullName:
        lang === 'en'
          ? 'Mountain Journal & Trail Archive'
          : 'Horský zápisník a Archív tras',
      brandSubtitle:
        lang === 'en'
          ? 'Hiking Trails & Mountain Archive'
          : 'Archív turistických tras a výšlapů',
      logoDataUrl: getBrandLogoDataUrl(lang),
      logoBannerUrl: getBrandBannerUrl(lang),
    };
  }
  return ctx;
}

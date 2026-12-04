import React, { createContext, useState, useContext, useEffect, ReactNode } from 'react';
import { cloudGet, cloudSet } from './tgx';
import { translations, LangCode } from './translations';
import { Profession, professionWords } from './professions';

type LanguageContextType = {
  lang: LangCode;
  setLang: (lang: LangCode) => void;
  /** Язык из профиля на сервере (например, выбран командой /language) — без пометки «выбран вручную» */
  adoptLang: (lang: string) => void;
  /** Пользователь сам выбирал язык в приложении (на этом устройстве или на другом — через облако Telegram) */
  manualLang: boolean;
  t: (key: string) => string;
  /** Профессия мастера, чей кабинет открыт: от неё слова «ученики», «пациенты» и т. п. Клиенту — null */
  profession: Profession | null;
  setProfession: (p: Profession | null) => void;
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const LANGS: LangCode[] = ['ru', 'uz', 'en'];

// Язык нужен уже при первой отрисовке: с ним же регистрируется новый клиент
const detectLang = (): LangCode => {
  // 1. Язык, выбранный вручную в приложении
  try {
    const manual = localStorage.getItem('app_manual_lang') as LangCode;
    if (LANGS.includes(manual)) return manual;
  } catch { /* приватный режим */ }
  // 2. Язык Telegram; остальные языки (испанский, немецкий и т. д.) — английский
  const tgCode = String((window as any).Telegram?.WebApp?.initDataUnsafe?.user?.language_code || '').slice(0, 2);
  if (tgCode) return LANGS.includes(tgCode as LangCode) ? tgCode as LangCode : 'en';
  // 3. Вне Telegram (веб-кабинет на компьютере) — язык браузера; языки СНГ — русский, прочие — тоже русский
  const browser = (navigator.languages?.length ? navigator.languages : [navigator.language || ''])
    .map((l) => String(l).slice(0, 2).toLowerCase());
  const found = browser.find((l) => LANGS.includes(l as LangCode) || ['uk', 'kk', 'ky', 'tg', 'be'].includes(l));
  if (found === 'uz' || found === 'en') return found;
  return 'ru';
};

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<LangCode>(detectLang);
  const [manualLang, setManualLang] = useState<boolean>(() => {
    try { return LANGS.includes(localStorage.getItem('app_manual_lang') as LangCode); } catch { return false; }
  });
  const [profession, setProfession] = useState<Profession | null>(null);

  // Язык, выбранный на другом устройстве, приходит из облака Telegram
  useEffect(() => {
    if (manualLang) return;
    cloudGet('lang').then((code) => {
      if (!LANGS.includes(code as LangCode)) return;
      setLangState(code as LangCode);
      setManualLang(true);
      try { localStorage.setItem('app_manual_lang', code); } catch { /* приватный режим */ }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Функция для ручного переключения языка (например, из настроек)
  const setLang = (newLang: LangCode) => {
    setLangState(newLang);
    setManualLang(true);
    // Сохраняем флаг, что юзер сам выбрал язык, чтобы больше не слушать Telegram
    try { localStorage.setItem('app_manual_lang', newLang); } catch { /* приватный режим */ }
    cloudSet('lang', newLang);
  };

  const adoptLang = (code: string) => {
    if (LANGS.includes(code as LangCode)) setLangState(code as LangCode);
  };

  // Функция перевода
  const words = professionWords(profession, lang);
  const t = (key: string): string => {
    return words[key] || translations[lang]?.[key] || translations['en'][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, adoptLang, manualLang, t, profession, setProfession }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
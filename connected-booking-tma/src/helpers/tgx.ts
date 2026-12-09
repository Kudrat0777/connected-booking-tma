/**
 * Возможности Telegram Mini Apps поновее: две кнопки внизу, скачивание файла, иконка на экран,
 * облако Telegram, предупреждение о несохранённом, полный экран.
 * Всё проверяет версию Telegram: в старых клиентах тихо ничего не делает.
 */
import { useEffect, useRef, useState } from 'react';
import { API_BASE } from './api';

const tg = (): any => (window as any).Telegram?.WebApp;

export const supports = (version: string): boolean => {
  const w = tg();
  try { return !!w?.isVersionAtLeast?.(version); } catch { return false; }
};

const mobile = (): boolean => ['ios', 'android'].includes(String(tg()?.platform || ''));

/* ---------- Облако Telegram: язык и город на всех устройствах пользователя ---------- */

export function cloudGet(key: string): Promise<string> {
  return new Promise((resolve) => {
    const cs = tg()?.CloudStorage;
    if (!cs || !supports('6.9')) { resolve(''); return; }
    try { cs.getItem(key, (err: unknown, value?: string) => resolve(err ? '' : value || '')); } catch { resolve(''); }
  });
}

export function cloudSet(key: string, value: string): void {
  const cs = tg()?.CloudStorage;
  if (!cs || !supports('6.9')) return;
  try { cs.setItem(key, value, () => undefined); } catch { /* не критично */ }
}

/* ---------- Две нативные кнопки внизу ---------- */

type BottomButton = { text: string; onClick: () => void; color?: string; textColor?: string };

/**
 * Главная и вторая кнопки Telegram внизу экрана. Возвращает true, если Telegram их показал —
 * тогда кнопки на самой странице прячем, чтобы не было дублей.
 */
export function useBottomButtons(main: BottomButton | null, secondary: BottomButton | null): boolean {
  const native = !!tg()?.SecondaryButton && supports('7.10');
  const mainRef = useRef(main);
  const secRef = useRef(secondary);
  mainRef.current = main;
  secRef.current = secondary;

  useEffect(() => {
    const w = tg();
    if (!native || !w) return undefined;
    const onMain = () => mainRef.current?.onClick();
    const onSec = () => secRef.current?.onClick();
    if (main) {
      w.MainButton.setParams({ text: main.text, color: main.color, text_color: main.textColor, is_active: true, is_visible: true });
      w.MainButton.onClick(onMain);
    }
    if (secondary) {
      w.SecondaryButton.setParams({ text: secondary.text, position: 'left', is_active: true, is_visible: true });
      w.SecondaryButton.onClick(onSec);
    }
    return () => {
      w.MainButton.offClick(onMain);
      w.MainButton.hide();
      w.SecondaryButton.offClick(onSec);
      w.SecondaryButton.hide();
    };
  }, [native, main?.text, secondary?.text]); // eslint-disable-line react-hooks/exhaustive-deps

  return native;
}

/* ---------- Файл записи для календаря ---------- */

/** Скачать .ics записи: в новых Telegram — своё окно загрузки, в старых — откроется ссылка. */
export async function addBookingToCalendar(bookingId: number): Promise<boolean> {
  const res = await fetch(`${API_BASE}/bookings/${bookingId}/calendar/`);
  if (!res.ok) return false;
  const { url, file_name } = await res.json();
  const w = tg();
  if (w?.downloadFile && supports('8.0')) {
    return new Promise((resolve) => {
      try { w.downloadFile({ url, file_name }, (ok: boolean) => resolve(!!ok)); } catch { resolve(false); }
    });
  }
  if (w?.openLink) w.openLink(url); else window.open(url, '_blank');
  return true;
}

/* ---------- Иконка на экран телефона ---------- */

const HOME_DISMISSED = 'home_offer_dismissed';

/** Показывать ли карточку «CTime на экран телефона»: только если Telegram умеет и иконки ещё нет. */
export function useHomeScreenOffer(): { show: boolean; add: () => void; dismiss: () => void } {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const w = tg();
    if (!w?.checkHomeScreenStatus || !supports('8.0') || !mobile()) return undefined;
    let alive = true;
    cloudGet(HOME_DISMISSED).then((dismissed) => {
      if (dismissed || !alive) return;
      try {
        w.checkHomeScreenStatus((status: string) => { if (alive) setShow(status === 'missed'); });
      } catch { /* старый клиент */ }
    });
    const added = () => setShow(false);
    w.onEvent?.('homeScreenAdded', added);
    return () => { alive = false; w.offEvent?.('homeScreenAdded', added); };
  }, []);

  return {
    show,
    add: () => { try { tg()?.addToHomeScreen(); } catch { /* старый клиент */ } },
    dismiss: () => { setShow(false); cloudSet(HOME_DISMISSED, '1'); },
  };
}

/* ---------- Несохранённые изменения ---------- */

/** Пока есть несохранённое — Telegram переспрашивает перед закрытием окна (текст вопроса — его). */
export function useClosingConfirmation(dirty: boolean): void {
  useEffect(() => {
    const w = tg();
    if (!w?.enableClosingConfirmation || !supports('6.2')) return undefined;
    if (dirty) w.enableClosingConfirmation(); else w.disableClosingConfirmation();
    return () => { try { w.disableClosingConfirmation(); } catch { /* ignore */ } };
  }, [dirty]);
}

/** «Выйти без сохранения?» с кнопками «Остаться» / «Выйти». true — выйти. */
export function askLeave(t: (key: string) => string, messageKey = 'tg_unsaved_generic'): Promise<boolean> {
  const title = t('tg_unsaved_title');
  const message = t(messageKey);
  const w = tg();
  return new Promise((resolve) => {
    if (w?.showPopup && supports('6.2')) {
      try {
        w.showPopup({
          title, message,
          buttons: [{ id: 'stay', type: 'default', text: t('tg_stay') }, { id: 'leave', type: 'destructive', text: t('tg_leave') }],
        }, (id: string) => resolve(id === 'leave'));
        return;
      } catch { /* ниже — обычный confirm */ }
    }
    resolve(window.confirm(`${title}\n${message}`));
  });
}

/**
 * Защита формы: пока dirty, закрытие окна переспрашивает Telegram, а guard(действие)
 * переспрашивает нашим текстом перед «Назад» / закрытием шторки.
 */
export function useUnsavedGuard(dirty: boolean, t: (key: string) => string, messageKey = 'tg_unsaved_generic') {
  useClosingConfirmation(dirty);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  return (proceed: () => void) => {
    if (!dirtyRef.current) { proceed(); return; }
    askLeave(t, messageKey).then((leave) => { if (leave) proceed(); });
  };
}

/* ---------- Полный экран ---------- */

// Сколько открытых экранов сейчас просят полный экран: при переходе между такими экранами
// (главная → профиль мастера) не выходим из него и не входим снова — без мигания.
let fullscreenUsers = 0;

/**
 * На телефоне разворачивает приложение на весь экран (без шапки Telegram), пока экран открыт.
 * Отступ сверху даёт CSS-переменная --tg-top (вырез экрана + кнопки Telegram).
 */
export function useFullscreen(enabled = true): void {
  useEffect(() => {
    const w = tg();
    if (!enabled || !w?.requestFullscreen || !supports('8.0') || !mobile()) return undefined;
    fullscreenUsers += 1;
    try { if (!w.isFullscreen) w.requestFullscreen(); } catch { /* не поддерживается */ }
    return () => {
      fullscreenUsers -= 1;
      setTimeout(() => {
        if (fullscreenUsers > 0) return;
        try { if (w.isFullscreen) w.exitFullscreen(); } catch { /* ignore */ }
      }, 0);
    };
  }, [enabled]);
}

/**
 * Держит отступы в актуальном состоянии:
 * --tg-top — сверху в полноэкранном режиме (вырез + кнопки Telegram), html[data-fs="1"] — режим включён;
 * --tg-bottom — снизу (полоска «домой» iPhone, жесты Android).
 */
export function initSafeArea(): void {
  const w = tg();
  if (!w) return;
  const apply = () => {
    const fs = !!w.isFullscreen;
    const top = fs ? (w.safeAreaInset?.top || 0) + (w.contentSafeAreaInset?.top || 0) : 0;
    const bottom = (w.safeAreaInset?.bottom || 0) + (w.contentSafeAreaInset?.bottom || 0);
    const root = document.documentElement;
    root.style.setProperty('--tg-top', `${top}px`);
    root.style.setProperty('--tg-bottom', `${bottom}px`);
    root.dataset.fs = fs && top > 0 ? '1' : '0';
  };
  apply();
  ['fullscreenChanged', 'safeAreaChanged', 'contentSafeAreaChanged'].forEach((e) => w.onEvent?.(e, apply));
}

/** Платформа для оформления (html[data-os]): ios — стекло, android — Material, other — ПК и веб. */
export function osOf(platform: string): 'ios' | 'android' | 'other' {
  if (['ios', 'macos'].includes(platform)) return 'ios';
  if (platform === 'android' || platform === 'android_x') return 'android';
  return 'other';
}

/**
 * Класс производительности Android-телефона, который Telegram пишет в User-Agent:
 * «Telegram-Android/11.2.3 (Samsung SM-A155F; Android 14; SDK 34; LOW)». На других платформах — ''.
 */
export function perfClass(ua: string = navigator.userAgent): '' | 'low' | 'average' | 'high' {
  const m = /Telegram-Android\/\S+ \([^)]*;\s*(LOW|AVERAGE|HIGH)\)/i.exec(ua);
  return m ? (m[1].toLowerCase() as 'low' | 'average' | 'high') : '';
}

/**
 * Ставит html[data-os] (оформление iOS / Android) и html[data-perf="low"] на слабых Android —
 * там без размытия и анимаций, как советует документация Telegram.
 * Свайп вниз для закрытия не трогаем: документация просит оставлять его включённым.
 */
export function initPlatform(): void {
  const w = tg();
  const root = document.documentElement;
  root.dataset.os = osOf(String(w?.platform || ''));
  const perf = perfClass();
  if (perf) root.dataset.perf = perf;
  // Сегодняшняя версия выключала свайпы — у тех, кто уже открывал её, вернуть их явно
  if (w?.enableVerticalSwipes && supports('7.7') && w.isVerticalSwipesEnabled === false) {
    try { w.enableVerticalSwipes(); } catch { /* старый клиент */ }
  }
}

/** Нижняя системная полоса Android и нижняя панель Telegram — в цвет нашей панели вкладок (#RRGGBB). */
export function setBottomBarColor(color: string): void {
  const w = tg();
  if (!w?.setBottomBarColor || !supports('7.10') || String(w.platform) !== 'android' || !/^#[0-9a-f]{6}$/i.test(color)) return;
  try { w.setBottomBarColor(color); } catch { /* старый клиент */ }
}

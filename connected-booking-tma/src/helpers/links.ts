// Таргет-ссылки и разбор start-параметра.
//
// Ссылка клиента:  https://t.me/<клиентский бот>?start=b_<slug заведения>__<источник>
//                  https://t.me/<клиентский бот>?start=m_<slug мастера>__<источник>
// Приглашение:     https://t.me/<бот мастеров>?start=join_<код>
// Бот передаёт параметр в Mini App как ?sp=..., фронт читает его через getStartParam().

export const CLIENT_BOT_USERNAME = import.meta.env.VITE_CLIENT_BOT_USERNAME || 'ConnectedTimeBot';
export const MASTER_BOT_USERNAME = import.meta.env.VITE_MASTER_BOT_USERNAME || 'ConnectedTimeMasterBot';

export type LinkSource = { id: string; labelKey: string; emoji: string };

// Метки источника: по ним в аналитике видно, откуда пришли клиенты.
/** Метки карт — у них отдельная вкладка «Карты» в веб-кабинете */
export const MAP_SOURCES = ['ym', 'dg', 'gm'];

export const LINK_SOURCES: LinkSource[] = [
  { id: '', labelKey: 'src_none', emoji: '🔗' },
  { id: 'ig', labelKey: 'src_ig', emoji: '📸' },
  { id: 'tg', labelKey: 'src_tg', emoji: '✈️' },
  { id: 'tt', labelKey: 'src_tt', emoji: '🎵' },
  { id: 'qr', labelKey: 'src_qr', emoji: '🔳' },
  { id: 'ym', labelKey: 'src_ym', emoji: '🗺' },
  { id: 'dg', labelKey: 'src_dg', emoji: '🧭' },
  { id: 'gm', labelKey: 'src_gm', emoji: '📍' },
];

/** Запись по кнопке из сообщения бота «Пора снова?» */
export const REBOOK_SOURCE = 'rebook';

export function sourceLabel(id: string, t: (key: string) => string): string {
  if (!id || id === 'direct') return t('src_direct');
  if (id === 'manual') return t('src_manual');
  if (id === REBOOK_SOURCE) return t('src_rebook');
  if (id === 'push') return t('ca_src_push'); // запись после сообщения о программе дня
  if (id === 'share') return t('src_share');  // пришёл по карточке «Поделиться»
  if (id === 'chat') return t('src_chat');    // записался через бота-секретаря
  const known = LINK_SOURCES.find((s) => s.id === id);
  return known ? t(known.labelKey) : id;
}

/** Короткая ссылка мастера на нашем домене: https://ctime.uz/kudrat, с источником — /kudrat/ig.
 *  Открывается страница мастера с карточкой для Telegram/Instagram и кнопкой в бота. */
export function masterShortLink(m: { slug: string; short_name?: string | null }, source = ''): string {
  const name = m.short_name || m.slug;
  return `${window.location.origin}/${name}${source ? `/${source}` : ''}`;
}

export function clientLink(kind: 'b' | 'm', slug: string, source = ''): string {
  const start = source ? `${kind}_${slug}__${source}` : `${kind}_${slug}`;
  return `https://t.me/${CLIENT_BOT_USERNAME}?start=${start}`;
}

export function inviteLink(code: string): string {
  return `https://t.me/${MASTER_BOT_USERNAME}?start=join_${code}`;
}

export type StartTarget =
  | { kind: 'business'; slug: string; source: string }
  | { kind: 'master'; slug: string; source: string }
  | { kind: 'legacy_master'; id: number }
  | { kind: 'join'; code: string }
  | { kind: 'review'; bookingId: number }
  | { kind: 'rebook'; bookingId: number }
  | { kind: 'class'; group: number; date: string }
  | { kind: 'bookings' }
  | { kind: 'move'; bookingId: number }
  | { kind: 'secretary' }
  | { kind: 'slots' }
  | null;

export function parseStartParam(raw: string | null | undefined): StartTarget {
  if (!raw) return null;
  // Команда /bookings в боте: сразу «Мои записи»
  if (raw === 'bookings') return { kind: 'bookings' };
  // «Настройки» из бота мастера: экран бота-секретаря
  if (raw === 'secretary') return { kind: 'secretary' };
  // «Выбрать самому» под вечерней подсказкой: шторка «Окна на завтра»
  if (raw === 'slots') return { kind: 'slots' };
  if (raw.startsWith('master_')) {
    const id = parseInt(raw.slice('master_'.length), 10);
    return Number.isFinite(id) ? { kind: 'legacy_master', id } : null;
  }
  if (raw.startsWith('review_')) {
    // Кнопка «Написать отзыв» из бота после визита
    const id = parseInt(raw.slice('review_'.length), 10);
    return Number.isFinite(id) ? { kind: 'review', bookingId: id } : null;
  }
  if (raw.startsWith('move_')) {
    // Кнопка «🔁 Перенести» под напоминанием: «Мои записи» и сразу выбор нового времени
    const id = parseInt(raw.slice('move_'.length), 10);
    return Number.isFinite(id) ? { kind: 'move', bookingId: id } : null;
  }
  if (raw.startsWith('rebook_')) {
    // Кнопка «Записаться снова» из сообщения бота «Пора снова?»
    const id = parseInt(raw.slice('rebook_'.length), 10);
    return Number.isFinite(id) ? { kind: 'rebook', bookingId: id } : null;
  }
  // Кнопка «Список записанных» из бота мастеров
  const cls = raw.match(/^class_(\d+)_(\d{4}-\d{2}-\d{2})$/);
  if (cls) return { kind: 'class', group: Number(cls[1]), date: cls[2] };
  if (raw.startsWith('join_')) {
    const code = raw.slice('join_'.length);
    return code ? { kind: 'join', code } : null;
  }
  const m = raw.match(/^([bm])_([A-Za-z0-9-]+)(?:__([a-z0-9_]{1,32}))?$/);
  if (!m) return null;
  return { kind: m[1] === 'b' ? 'business' : 'master', slug: m[2], source: m[3] || '' };
}

// Источник запоминаем на время сессии, чтобы приписать его к записи клиента.
const SOURCE_KEY = 'ctime_source';

export function rememberSource(source: string) {
  try { sessionStorage.setItem(SOURCE_KEY, source); } catch { /* приватный режим */ }
}

export function currentSource(): string {
  try { return sessionStorage.getItem(SOURCE_KEY) || ''; } catch { return ''; }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* упадём в запасной вариант */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  document.body.removeChild(ta);
  return ok;
}

export function shareToTelegram(url: string, text: string) {
  const full = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  const tg = (window as any).Telegram?.WebApp;
  if (tg?.openTelegramLink) tg.openTelegramLink(full);
  else window.open(full, '_blank');
}

// Запись, которую надо сразу открыть на переносе (из бота). Читается один раз.
const MOVE_KEY = 'ctime_move';
export function rememberMove(id: number) {
  try { sessionStorage.setItem(MOVE_KEY, String(id)); } catch { /* приватный режим */ }
}
export function takeMoveTarget(): number | null {
  try {
    const v = sessionStorage.getItem(MOVE_KEY);
    sessionStorage.removeItem(MOVE_KEY);
    return v ? Number(v) || null : null;
  } catch { return null; }
}

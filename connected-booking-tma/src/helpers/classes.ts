// Групповые занятия: расписание и запись ученика, кабинет инструктора.
import { currentSource } from './links';

const API = import.meta.env.VITE_API_BASE || '/api';

export type ClassSession = {
  group: number; name: string; start: string; duration: number; address: string; price: number | null;
  capacity: number | null; taken: number; waiting: number; cutoff_minutes: number;
  state: 'open' | 'closed' | 'full' | 'canceled'; my: 'active' | 'waiting' | null; came?: number;
  format?: ClassFormat; my_online?: boolean; join_url?: string; group_link?: string;
};
/** Формат группы: в зале, онлайн (видеочат в закрытой группе Telegram) или оба */
export type ClassFormat = 'hall' | 'online' | 'both';
export type ClassDay = {
  date: string; sessions: ClassSession[];
  program: { title: string; description: string; special: boolean; rule: boolean } | null;
};
export type ClassSchedule = { subscribed: boolean; days: ClassDay[] };
export type MyClass = {
  group: number; group_name: string; date: string; start: string; status: 'active' | 'waiting';
  master: number; master_name: string; avatar_url: string; address: string; program: string;
  online?: boolean; join_url?: string; group_link?: string;
};
export type ClassGroup = {
  id: number; name: string; weekdays: number[]; start: string; duration: number; address: string;
  price: number | null; capacity: number | null; cutoff_minutes: number; format?: ClassFormat;
};
export type OnlineRoom = { connected: boolean; title: string; kick_expired: boolean; live: boolean; bot: string };
export type ClassProgram = { title: string; description: string };
export type ClassRule = { kind: 'weekly' | 'last'; weekday: number; title: string; description: string };
export type ClassManage = {
  groups: ClassGroup[]; programs: ClassProgram[]; rules: ClassRule[]; advance: 'day' | 'week';
  push_enabled: boolean; notify_signups: boolean; notify_summary: boolean; miss_nudge: boolean;
  next_index: number; subscribers: number; days: ClassDay[]; online?: OnlineRoom;
};
export type RosterRow = {
  id: number; name: string; status: 'active' | 'waiting'; username: string; phone: string;
  attendance: '' | 'came' | 'missed'; attended_at: string | null; attend_how: '' | 'qr' | 'hand'; walk_in: boolean;
  telegram_id?: number; pay?: PayInfo;
};
/** Экран отметки по QR: ссылка меняется каждые 30 секунд */
export type AttendState = {
  open: boolean; link: string; refresh_in: number; came: number; total: number;
  feed: { id: number; name: string; at: string | null; how: string; walk_in: boolean }[];
};

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`${API}/${path}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.detail || '');
  return data;
}

export const fetchClassSchedule = (master: number, days = 31) => call<ClassSchedule>(`classes/schedule/?master=${master}&days=${days}`);
export const fetchMyClasses = () => call<MyClass[]>('classes/my/');
export const fetchClassHistory = () => call<MyClass[]>('classes/history/');
export const classSignup = (group: number, date: string, online?: boolean) =>
  call<{ status: 'active' | 'waiting' }>('classes/signup/', 'POST', { group, date, source: currentSource(), online: !!online });
export const classLeave = (group: number, date: string) => call('classes/leave/', 'POST', { group, date });
export const classMove = (group: number, date: string, to_group: number, to_date?: string) =>
  call('classes/move/', 'POST', { group, date, to_group, to_date });
export const classSubscribe = (master: number, on: boolean) => call<{ subscribed: boolean }>('classes/subscribe/', 'POST', { master, on });

export const fetchClassManage = () => call<ClassManage>('class-manage/');
export const saveGroup = (g: Omit<ClassGroup, 'id'>, id?: number) =>
  id ? call<ClassManage>(`class-manage/${id}/`, 'PATCH', g) : call<ClassManage>('class-manage/', 'POST', g);
export const deleteGroup = (id: number) => call<ClassManage>(`class-manage/${id}/`, 'DELETE');
export const savePrograms = (programs: ClassProgram[], next_index?: number) =>
  call<ClassManage>('class-manage/programs/', 'PUT', { programs, next_index });
export const saveRules = (rules: ClassRule[]) => call<ClassManage>('class-manage/rules/', 'PUT', { rules });
export const saveClassOptions = (o: { advance?: 'day' | 'week'; push_enabled?: boolean; notify_signups?: boolean; notify_summary?: boolean; miss_nudge?: boolean; online_kick?: boolean }) =>
  call<ClassManage>('class-manage/options/', 'POST', o);
export const onlineOff = () => call<ClassManage>('class-manage/online_off/', 'POST', {});

/**
 * «Вступить в группу занятий»: открыть ссылку группы в Telegram и отметить нажатие на сервере
 * (во время занятия это отметка «пришёл»). Вне Telegram — обычный переход по ссылке.
 */
export function openClassGroup(item: { join_url?: string; group_link?: string }) {
  const w = (window as any).Telegram?.WebApp;
  if (item.group_link && w?.openTelegramLink) {
    if (item.join_url) fetch(item.join_url, { redirect: 'manual', credentials: 'omit' }).catch(() => undefined);
    try { w.openTelegramLink(item.group_link); return; } catch { /* ниже — обычная ссылка */ }
  }
  const url = item.join_url || item.group_link;
  if (url) window.open(url, '_blank');
}
export const fetchAttendQr = (group: number, date: string) => call<AttendState>(`class-manage/${group}/attend_qr/?date=${date}`);
export const markAttend = (group: number, date: string, o: { signup_id?: number; came?: boolean; all?: boolean }) =>
  call<AttendState>(`class-manage/${group}/attend/`, 'POST', { date, ...o });
/** Отмечать можно с 30 минут до начала и сутки после конца; QR — до конца занятия */
export const attendWindow = (s: { start: string; duration: number }, now = Date.now()) => {
  const start = new Date(s.start).getTime();
  const end = start + s.duration * 60000;
  return { qr: now >= start - 30 * 60000 && now <= end, edit: now >= start - 30 * 60000 && now <= end + 24 * 3600000 };
};
export const fetchRoster = (group: number, date: string) => call<RosterRow[]>(`class-manage/${group}/roster/?date=${date}`);
export const setSessionCanceled = (group: number, date: string, canceled: boolean) =>
  call<ClassManage>(`class-manage/${group}/${canceled ? 'cancel' : 'restore'}_session/`, 'POST', { date });

/** Бот может писать только тем, кто разрешил: спрашиваем при подписке и записи. */
export function askWriteAccess(): Promise<boolean> {
  const tg = (window as any).Telegram?.WebApp;
  return new Promise((resolve) => {
    if (!tg?.requestWriteAccess || tg.initDataUnsafe?.user?.allows_write_to_pm) { resolve(true); return; }
    try { tg.requestWriteAccess((ok: boolean) => resolve(!!ok)); } catch { resolve(true); }
  });
}

/** Даты расписания — календарные дни, без часового пояса телефона. */
export const dayLabel = (date: string, locale: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, { ...opts, timeZone: 'UTC' });
/** 0 — понедельник (2024-01-01 — понедельник). */
export const weekdayName = (w: number, locale: string, weekday: 'short' | 'long' = 'short') =>
  dayLabel(`2024-01-0${w + 1}`, locale, { weekday });

export type ClassAnalytics = {
  period: 'week' | 'month' | 'half'; from: string; to: string;
  signups: number; prev_signups: number; students: number; newcomers: number;
  fill: number | null; held: number; canceled: number; dropped: number; attendance: number | null; missed: number;
  passes_sold?: number; passes_revenue?: number;
  bars: { start: string; end: string; count: number }[];
  groups: { id: number; name: string; start: string; capacity: number | null; sessions: number; avg: number; fill: number | null }[];
  programs: { title: string; avg: number; sessions: number }[];
  lost: { telegram_id: number; name: string; username: string; last: string }[];
  sources: { source: string; count: number }[];
  subscribers: number;
};
export const fetchClassAnalytics = (period: ClassAnalytics['period']) => call<ClassAnalytics>(`class-manage/analytics/?period=${period}`);

export type StudentTag = '' | 'new' | 'lost';
export type ClassStudent = {
  telegram_id: number; name: string; username: string; phone: string;
  total: number; since: string | null; last: string | null;
  next: { date: string; start: string; group: string; status: 'active' | 'waiting' } | null;
  groups: string[]; canceled: number; tag: StudentTag; note: string; subscribed: boolean;
};
export type ClassStudentCard = Omit<ClassStudent, 'last' | 'groups' | 'next'> & {
  this_month: number; prev_month: number;
  last: { date: string; group: string; program: string } | null;
  next: (ClassStudent['next'] & { program: string }) | null;
  groups: { name: string; start: string; count: number }[];
  history: { date: string; group: string; program: string; status: 'booked' | 'done' | 'canceled' | 'waiting' | 'missed' }[];
  passes?: ClassPassRow[];
};
export const fetchClassStudents = (q = '', kind: 'all' | 'active' | 'new' | 'lost' = 'all') =>
  call<ClassStudent[]>(`class-manage/students/?q=${encodeURIComponent(q)}&kind=${kind}`);
export const fetchClassStudent = (tid: number) => call<ClassStudentCard>(`class-manage/students/${tid}/`);
export const saveClassStudentNote = (tid: number, text: string) =>
  call<{ note: string }>(`class-manage/students/${tid}/`, 'PUT', { text });

export type ClassPause = {
  id: number; start_date: string; end_date: string; note: string; message: string;
  groups: { id: number; name: string }[];
};
export type PauseInput = { start_date: string; end_date: string; groups: number[]; note?: string; message?: string };
export const fetchPauses = () => call<ClassPause[]>('class-manage/pauses/');
export const previewPause = (p: PauseInput) => call<{ affected: number }>('class-manage/pauses/', 'POST', { ...p, dry_run: true });
export const createPause = (p: PauseInput) => call<ClassPause & { affected: number }>('class-manage/pauses/', 'POST', p);
export const deletePause = (id: number) => call<null>(`class-manage/pauses/${id}/`, 'DELETE');

// ---------- Абонементы ----------
export type PassTariff = { id: number; name: string; classes: number | null; days: number; price: number | null; group_ids: number[]; sell_online?: boolean };
export type PassUseRow = { id: number; date: string; group: string; reason: 'came' | 'missed' | 'signup'; refunded: boolean; can_undo?: boolean };
export type ClassPassRow = {
  id: number; telegram_id: number; client_name: string; name: string; classes: number | null; used: number; left: number | null;
  group_ids: number[]; starts_on: string; ends_on: string; price: number | null; paid: boolean; pay_method: '' | 'cash' | 'transfer' | 'online';
  canceled: boolean; created_at: string; can_cancel: boolean; tariff_id: number | null;
  status?: 'active' | 'done' | 'canceled'; ending?: boolean; tags?: string[]; uses?: PassUseRow[];
  master_name?: string; master_id?: number; groups?: string[];
};
export type PassList = { items: ClassPassRow[]; counts: Record<'active' | 'ending' | 'unpaid' | 'done', number>; sold_30d: number; sold_30d_count: number };
export type PayInfo =
  | { kind: 'pass'; charged: boolean; name: string; left: number | null; total: number | null; ends_on: string; paid: boolean }
  | { kind: 'single'; charged: false; paid: boolean; price: number | null };

export const fetchTariffs = () => call<PassTariff[]>('passes/tariffs/');
export const saveTariff = (t: Omit<PassTariff, 'id'>, id?: number) =>
  (id ? call<PassTariff>(`passes/tariffs/${id}/`, 'PATCH', t) : call<PassTariff>('passes/tariffs/', 'POST', t));
export const deleteTariff = (id: number) => call<null>(`passes/tariffs/${id}/`, 'DELETE');
export const fetchPasses = (status: string, q = '') => call<PassList>(`passes/?status=${status}&q=${encodeURIComponent(q)}`);
export const fetchPass = (id: number) => call<ClassPassRow>(`passes/${id}/`);
export const issuePass = (o: { telegram_id: number; tariff_id: number; pay_method: '' | 'cash' | 'transfer'; price?: number | null; starts_on?: string }) =>
  call<ClassPassRow>('passes/', 'POST', o);
export const passAction = (id: number, action: 'pay' | 'cancel' | 'undo', body: Record<string, unknown> = {}) =>
  call<ClassPassRow>(`passes/${id}/${action}/`, 'POST', body);
export type PassSettings = { charge_no_show: boolean; online_pay: boolean; online_ready: boolean; online_test: boolean; provider: string };
export const fetchPassSettings = () => call<PassSettings>('passes/settings/');
export const savePassSettings = (o: Partial<Pick<PassSettings, 'charge_no_show' | 'online_pay'>>) => call<PassSettings>('passes/settings/', 'POST', o);
export type PassShop = { online: boolean; test: boolean; provider: string; tariffs: PassTariff[] };
export const fetchPassShop = (master: number) => call<PassShop>(`passes/shop/?master=${master}`);
export const buyPass = (tariff_id: number) => call<{ link: string; payment_id: number }>('passes/buy/', 'POST', { tariff_id });
export type OnlinePayment = { id: number; client_name: string; telegram_id: number; tariff: string; amount: number; status: 'paid' | 'refunded';
  provider: string; test: boolean; paid_at: string | null; pass_id: number | null; no: string };
export const fetchOnlinePayments = () => call<{ items: OnlinePayment[]; sum_30d: number; count_30d: number }>('passes/payments/');
export const refundPayment = (id: number) => call<OnlinePayment>(`passes/payments/${id}/refund/`, 'POST', {});
/** Окно оплаты Telegram; вне Telegram — ссылка в новой вкладке. Возвращает статус: paid / cancelled / failed / pending. */
export function openInvoice(link: string): Promise<string> {
  const tg = (window as any).Telegram?.WebApp;
  if (tg?.openInvoice && tg.initData) return new Promise((resolve) => tg.openInvoice(link, (status: string) => resolve(status)));
  window.open(link, '_blank');
  return Promise.resolve('pending');
}
export const fetchMyPasses = () => call<ClassPassRow[]>('passes/mine/');
export const paySingle = (group: number, date: string, signup_id: number, paid: boolean) =>
  call<{ pay: PayInfo }>(`class-manage/${group}/pay/`, 'POST', { date, signup_id, paid });

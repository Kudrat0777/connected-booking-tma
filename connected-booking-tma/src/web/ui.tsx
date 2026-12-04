// Общие цвета и мелочи веб-кабинета (светлая тема, как в макете).
import React from 'react';

export const C = {
  page: '#F2F3F5', bg: '#F7F8FA', card: '#FFFFFF', ink: '#14161A', ink2: '#1D7A46', hint: '#62656B', line: '#E4E6EA',
  green: '#50C878', onGreen: '#14261B', soft: '#E9F7EF', red: '#B0304A', redSoft: '#FDEBEE', warn: '#B25E00', warnSoft: '#FFF4E5',
};

export const TONES = ['#FDEBEE', '#F3ECFD', '#FDF1E7', '#E8F1FD', '#E7F7F8', '#E9F7EF'];

export const Logo: React.FC<{ size?: number }> = ({ size = 26 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#1C1D21" strokeWidth="2.4" strokeLinecap="round">
    <path d="M17.2 7.2a6.8 6.8 0 1 0 0 9.6" /><circle cx="19" cy="12" r="2.4" fill="#50C878" stroke="none" />
  </svg>
);

export const btn = (kind: 'green' | 'red' | 'line' = 'line', h = 40): React.CSSProperties => ({
  height: h, padding: '0 14px', borderRadius: 10, fontFamily: 'inherit', fontSize: 14, fontWeight: kind === 'line' ? 600 : 800,
  cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, whiteSpace: 'nowrap',
  border: kind === 'line' ? `1px solid ${C.line}` : 'none',
  background: kind === 'green' ? C.green : kind === 'red' ? C.redSoft : '#fff',
  color: kind === 'green' ? C.onGreen : kind === 'red' ? C.red : C.ink,
});

export const pad = (n: number) => String(n).padStart(2, '0');
export const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** YYYY-MM-DD по Ташкенту */
export function isoDay(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return parts;
}
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00+05:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
}
export function dayTitle(iso: string, locale: string): string {
  const d = new Date(`${iso}T12:00:00+05:00`);
  const text = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Tashkent', weekday: 'short', day: 'numeric', month: 'long' }).format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
export const localeOf = (lang: string) => (lang === 'uz' ? 'uz-Latn-UZ' : lang === 'en' ? 'en-GB' : 'ru-RU');

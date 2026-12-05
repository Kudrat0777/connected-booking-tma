// Экран отметки по QR для инструктора (Mini App): код меняется каждые 30 секунд,
// счётчик и аватары отметившихся обновляются сами, экран не гаснет.
import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

import { AttendState, fetchAttendQr } from '../helpers/classes';
import { useLanguage } from '../helpers/LanguageContext';
import { fill } from '../helpers/translationsBusiness';

const COLORS = [['#E8F1FD', '#1F5FAD'], ['#FDEFF4', '#B0306A'], ['#FFF3E0', '#B25E00'], ['#E9F7EF', '#1D7A46'], ['#F1ECFD', '#6236C2']];

/** Не даём экрану погаснуть, пока открыт код */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return undefined;
    let lock: any = null;
    let alive = true;
    const take = () => (navigator as any).wakeLock.request('screen').then((l: any) => { if (alive) lock = l; else l.release(); }).catch(() => undefined);
    take();
    const again = () => { if (document.visibilityState === 'visible') take(); };
    document.addEventListener('visibilitychange', again);
    return () => { alive = false; document.removeEventListener('visibilitychange', again); lock?.release?.(); };
  }, [on]);
}

/** Опрашивает экран отметки: ссылка, счётчик, лента. Вызывающий рисует сам. */
export function useAttend(group: number, date: string, every = 3000) {
  const [state, setState] = useState<AttendState | null>(null);
  const [qr, setQr] = useState('');
  const [left, setLeft] = useState(30);
  const link = useRef('');
  useEffect(() => {
    let alive = true;
    const load = () => fetchAttendQr(group, date).then((s) => {
      if (!alive) return;
      setState(s);
      setLeft(s.refresh_in);
      if (s.link !== link.current) {
        link.current = s.link;
        QRCode.toDataURL(s.link, { margin: 1, width: 640, errorCorrectionLevel: 'M', color: { dark: '#14161A', light: '#FFFFFF' } })
          .then((d) => alive && setQr(d)).catch(() => undefined);
      }
    }).catch(() => undefined);
    load();
    const poll = window.setInterval(load, every);
    const tick = window.setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => { alive = false; window.clearInterval(poll); window.clearInterval(tick); };
  }, [group, date, every]);
  return { state, qr, left };
}

export const Ring: React.FC<{ part: number; size?: number; color?: string; track?: string }> = ({ part, size = 20, color = '#50C878', track = '#E4E6EA' }) => {
  const r = size / 2 - 3;
  const len = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth="3" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round"
        strokeDasharray={`${len * part} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray 1s linear' }} />
    </svg>
  );
};

export const AttendQr: React.FC<{ group: number; date: string; title: string; sub: string; onList: () => void; onClose: () => void }> = ({ group, date, title, sub, onList, onClose }) => {
  const { t } = useLanguage();
  const { state, qr, left } = useAttend(group, date);
  useWakeLock(true);
  const feed = state?.feed || [];

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'var(--tg-theme-secondary-bg-color, #F2F3F5)', color: 'var(--tg-theme-text-color, #14161A)', overflowY: 'auto',
      padding: 'calc(var(--tg-top, 0px) + 12px) 18px 24px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" aria-label="‹" onClick={onClose} style={{ border: 'none', background: 'none', fontSize: 26, color: 'var(--tg-theme-hint-color)', padding: 0, cursor: 'pointer' }}>‹</button>
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <b style={{ fontSize: 18 }}>{title}</b><span style={{ fontSize: 13, color: 'var(--tg-theme-hint-color)' }}>{sub}</span>
        </span>
      </div>
      <div style={{ padding: '22px 18px 18px', borderRadius: 28, background: '#fff', color: '#14161A', boxShadow: '0 8px 30px rgba(0,0,0,.08)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
        <b style={{ fontSize: 15, textAlign: 'center' }}>{t('at_scan')}</b>
        <div style={{ width: 'min(78vw, 300px)', aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {qr && state?.open !== false ? <img src={qr} alt="QR" style={{ width: '100%', height: '100%', imageRendering: 'pixelated' }} /> : <span style={{ color: '#62656B', textAlign: 'center', fontSize: 14 }}>{state ? t('at_closed') : '…'}</span>}
        </div>
        {state?.open !== false && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#62656B' }}>
            <Ring part={left / 30} />{fill(t('at_refresh'), { n: left })}
          </span>
        )}
      </div>
      <div style={{ padding: '14px 16px', borderRadius: 18, background: 'var(--tg-theme-bg-color, #fff)', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <b style={{ fontSize: 26 }}>{state?.came ?? 0} <span style={{ fontSize: 16, color: 'var(--tg-theme-hint-color)' }}>{fill(t('at_of'), { n: state?.total ?? 0 })}</span></b>
          <span style={{ fontSize: 13, color: 'var(--tg-theme-hint-color)' }}>{t('at_came_of')}</span>
        </span>
        <span style={{ display: 'inline-flex' }}>
          {feed.slice(0, 5).map((f, i) => (
            <span key={f.id} style={{ marginLeft: i ? -8 : 0, width: 30, height: 30, borderRadius: 15, border: '2px solid var(--tg-theme-bg-color, #fff)', background: COLORS[f.id % 5][0], color: COLORS[f.id % 5][1], fontWeight: 800, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {(f.name || '?').slice(0, 1).toUpperCase()}
            </span>
          ))}
        </span>
        {feed.length > 5 && <span style={{ fontSize: 13, color: 'var(--tg-theme-hint-color)' }}>+{feed.length - 5}</span>}
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" onClick={onList} style={{ flex: 1, height: 50, borderRadius: 14, border: 'none', background: 'var(--tg-theme-bg-color, #fff)', color: 'inherit', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>{t('at_list')}</button>
        <button type="button" onClick={onClose} style={{ flex: 1, height: 50, borderRadius: 14, border: 'none', background: '#50C878', color: '#14261B', fontSize: 15, fontWeight: 800, cursor: 'pointer' }}>{t('at_done')}</button>
      </div>
      <span style={{ fontSize: 12, color: 'var(--tg-theme-hint-color)', textAlign: 'center', lineHeight: 1.45 }}>{t('at_screen')}</span>
    </div>
  );
};

// «QR на экран»: большой код для ноутбука или телевизора у входа и живая лента отметившихся.
import React, { useEffect } from 'react';

import { Ring, useAttend, useWakeLock } from '../components/AttendQr';
import { C } from './ui';
import { Avatar, useT } from './kit';

export const Projector: React.FC<{ group: number; date: string; studio: string; title: string; program: string; onClose: () => void }> = ({ group, date, studio, title, program, onClose }) => {
  const { t } = useT();
  const { state, qr, left } = useAttend(group, date, 2500);
  useWakeLock(true);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined);
  const close = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined); onClose(); };
  const came = state?.came ?? 0;
  const total = state?.total ?? 0;
  const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' }) : '');

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: '#14161A', color: '#F5F5F5', display: 'flex', flexDirection: 'column', fontFamily: 'inherit' }}>
      <div style={{ flex: 1, display: 'flex', gap: 48, padding: '40px 64px', boxSizing: 'border-box', minHeight: 0 }}>
        <div style={{ flex: '0 0 auto', width: 'min(46vw, 640px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20 }}>
          <span style={{ fontSize: 18, color: '#9AA0A8' }}>{studio}</span>
          <b style={{ fontSize: 40, textAlign: 'center', lineHeight: 1.15 }}>{title}{program && <><br /><span style={{ color: C.green }}>{program}</span></>}</b>
          <div style={{ padding: 22, borderRadius: 32, background: '#fff', width: 'min(34vw, 62vh, 420px)', aspectRatio: '1', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {qr && state?.open !== false ? <img src={qr} alt="QR" style={{ width: '100%', height: '100%', imageRendering: 'pixelated' }} />
              : <span style={{ color: '#62656B', fontSize: 18, textAlign: 'center' }}>{state ? t('pj_closed') : '…'}</span>}
          </div>
          <b style={{ fontSize: 20, textAlign: 'center' }}>{t('pj_cta')}</b>
          {state?.open !== false && <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#9AA0A8' }}><Ring part={left / 30} size={22} track="rgba(255,255,255,.15)" />{t('pj_refresh', { n: left })}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
            <b style={{ fontSize: 72, lineHeight: 1 }}>{came}</b><span style={{ fontSize: 26, color: '#9AA0A8' }}>{t('pj_here', { n: total })}</span>
          </div>
          <div style={{ height: 10, borderRadius: 5, background: 'rgba(255,255,255,.1)' }}>
            <div style={{ width: `${total ? Math.min(100, (100 * came) / total) : 0}%`, height: 10, borderRadius: 5, background: C.green, transition: 'width .4s' }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8, overflow: 'hidden' }}>
            {(state?.feed || []).slice(0, 9).map((f, i) => (
              <div key={f.id} style={{
                display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', borderRadius: 16,
                background: i === 0 ? 'rgba(80,200,120,.16)' : 'rgba(255,255,255,.05)', boxShadow: i === 0 ? 'inset 0 0 0 1px rgba(80,200,120,.5)' : 'none',
              }}>
                <Avatar name={f.name || '?'} seed={f.id} size={44} />
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <b style={{ fontSize: 20 }}>{(f.name || '—').split(' ')[0]}</b>
                  <span style={{ fontSize: 14, color: '#9AA0A8' }}>{[time(f.at), f.walk_in ? t('att_walk').toLowerCase() : f.how === 'hand' ? t('att_by_you').split(' · ')[1] : ''].filter(Boolean).join(' · ')}</span>
                </span>
                <span style={{ fontSize: 24, color: C.green }}>✓</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div style={{ height: 56, flex: '0 0 auto', padding: '0 64px', display: 'flex', alignItems: 'center', gap: 12, borderTop: '1px solid rgba(255,255,255,.08)', fontSize: 14, color: '#9AA0A8' }}>
        {t('pj_footer')}
        <button type="button" onClick={full} style={{ marginLeft: 'auto', padding: '8px 14px', borderRadius: 10, border: 'none', background: 'rgba(255,255,255,.08)', color: '#fff', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{t('pj_full')}</button>
        <button type="button" onClick={close} style={{ padding: '8px 14px', borderRadius: 10, border: 'none', background: 'rgba(255,255,255,.08)', color: '#fff', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>✕ {t('close')}</button>
      </div>
    </div>
  );
};

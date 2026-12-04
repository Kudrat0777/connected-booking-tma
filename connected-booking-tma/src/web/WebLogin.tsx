// Вход в веб-кабинет: QR со ссылкой на бота мастера, подтверждение — кнопкой «Войти» в Telegram.
import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

import { API_BASE } from '../helpers/api';
import { CLIENT_BOT_USERNAME, MASTER_BOT_USERNAME } from '../helpers/links';
import { useLanguage } from '../helpers/LanguageContext';
import { C, Logo } from './ui';
import { wt } from './texts';

type Ticket = { token: string; link: string };

export const WebLogin: React.FC<{ onLoggedIn: () => void }> = ({ onLoggedIn }) => {
  const { lang } = useLanguage();
  const t = (k: Parameters<typeof wt>[1], v?: Record<string, string>) => wt(lang, k, v);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [qr, setQr] = useState('');
  const [denied, setDenied] = useState(false);
  const alive = useRef(true);

  const fresh = async () => {
    const res = await fetch(`${API_BASE}/web/login/`, { method: 'POST' });
    if (!res.ok) return;
    const data: Ticket = await res.json();
    setTicket(data);
    setQr(await QRCode.toDataURL(data.link, { margin: 1, width: 240, color: { dark: '#14161A', light: '#FFFFFF' } }));
  };

  useEffect(() => {
    alive.current = true;
    fresh();
    return () => { alive.current = false; };
  }, []);

  // Опрашиваем, подтвердил ли мастер вход в боте
  useEffect(() => {
    if (!ticket) return undefined;
    const timer = window.setInterval(async () => {
      const res = await fetch(`${API_BASE}/web/login/${ticket.token}/`).catch(() => null);
      if (!res || !res.ok || !alive.current) return;
      const { status } = await res.json();
      if (status === 'approved') { window.clearInterval(timer); onLoggedIn(); }
      if (status === 'denied') { setDenied(true); fresh(); }
      if (status === 'expired') fresh();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [ticket?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ minHeight: '100vh', background: C.page, color: C.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, boxSizing: 'border-box' }}>
      <div style={{ width: '100%', maxWidth: 920, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', background: '#fff', borderRadius: 28, overflow: 'hidden', boxShadow: '0 10px 40px rgba(0,0,0,.08)' }}>
        <div style={{ padding: 48, background: 'linear-gradient(160deg, #E9F7EF, #F7FBF8)', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 44, height: 44, borderRadius: 12, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Logo /></span>
            <b style={{ fontSize: 20 }}>CTime</b>
          </div>
          <h1 style={{ margin: '24px 0 0', fontSize: 34, lineHeight: 1.15, fontWeight: 800 }}>{t('title')}</h1>
          <span style={{ fontSize: 16, lineHeight: 1.5, color: C.hint }}>{t('about')}</span>
          <ul style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: 15, lineHeight: 1.8 }}>
            <li>{t('b1')}</li><li>{t('b2')}</li><li>{t('b3')}</li>
          </ul>
        </div>
        <div style={{ padding: 48, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
          <b style={{ fontSize: 22 }}>{t('login')}</b>
          <span style={{ fontSize: 14, color: C.hint, maxWidth: 320, lineHeight: 1.45 }}>{t('scan', { bot: MASTER_BOT_USERNAME })}</span>
          <div style={{ width: 240, height: 240, padding: 10, borderRadius: 18, border: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {qr ? <img src={qr} alt="QR" width={240} height={240} /> : <span style={{ color: C.hint }}>…</span>}
          </div>
          <span style={{ fontSize: 13, color: denied ? C.red : C.hint, display: 'flex', alignItems: 'center', gap: 8 }}>
            {!denied && <span style={{ width: 8, height: 8, borderRadius: 4, background: '#FF9500' }} />}
            {denied ? t('denied') : t('waiting')}
          </span>
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, color: C.hint, fontSize: 13 }}>
            <span style={{ flex: 1, height: 1, background: C.line }} />{t('or')}<span style={{ flex: 1, height: 1, background: C.line }} />
          </div>
          <a href={ticket?.link || '#'} target="_blank" rel="noreferrer" style={{
            width: '100%', height: 50, borderRadius: 14, background: '#2AABEE', color: '#fff', fontSize: 16, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none',
          }}>{t('open_tg')}</a>
          <a href={`https://t.me/${MASTER_BOT_USERNAME}`} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: C.hint }}>{t('no_account', { bot: MASTER_BOT_USERNAME })}</a>
          <a href={`https://t.me/${CLIENT_BOT_USERNAME}`} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: C.ink2, fontWeight: 600 }}>{t('client')}</a>
        </div>
      </div>
    </div>
  );
};

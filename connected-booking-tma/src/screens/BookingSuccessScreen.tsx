import React, { useEffect, useState } from 'react';

import { Booking } from '../helpers/api';
import { BRAND } from '../helpers/brand';
import { useLanguage } from '../helpers/LanguageContext';
import { addBookingToCalendar, useBottomButtons, useHomeScreenOffer } from '../helpers/tgx';
import { Konnektik } from '../components/Konnektik';
import { PrimaryButton, card, money } from '../components/ui';
import { useWhen } from './ClientHomeScreen';

type Props = {
  booking: Booking;
  onGoHome: () => void;        // «К моим записям»
  onBookMore?: () => void;     // «Ещё запись»
};

const CalendarIcon = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 6.5h16v13H4z" /><path d="M4 10.5h16M8.5 4v4M15.5 4v4" /><path d="M12 13v4M10 15h4" />
  </svg>
);

const Logo = () => (
  <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1C1D21" strokeWidth="2.4" strokeLinecap="round">
    <path d="M17.2 7.2a6.8 6.8 0 1 0 0 9.6" /><circle cx="19" cy="12" r="2.4" fill={BRAND.accent} stroke="none" />
  </svg>
);

export const BookingSuccessScreen: React.FC<Props> = ({ booking, onGoHome, onBookMore }) => {
  const { t } = useLanguage();
  const when = useWhen();
  const home = useHomeScreenOffer();
  const [calBusy, setCalBusy] = useState(false);

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (!tg) return;
    tg.BackButton.hide();
    tg.HapticFeedback?.notificationOccurred('success');
  }, []);

  // Внизу две кнопки Telegram: «Ещё запись» и «Мои записи». В старых клиентах — кнопки на странице
  const native = useBottomButtons(
    { text: t('bs_my_bookings'), onClick: onGoHome, color: BRAND.accent, textColor: BRAND.onAccent },
    onBookMore ? { text: t('tg_book_more'), onClick: onBookMore } : null,
  );

  const addToCalendar = async () => {
    setCalBusy(true);
    const ok = await addBookingToCalendar(booking.id).catch(() => false);
    setCalBusy(false);
    if (!ok) (window as any).Telegram?.WebApp?.showAlert?.(t('tg_calendar_fail'));
  };

  const serviceName = booking.service_name || booking.slot?.service?.name || '';
  const masterName = booking.master_name || booking.slot?.service?.master_name || '';
  const info = booking.master_info;
  const pending = booking.status === 'pending';

  return (
    <div style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)', minHeight: '100vh', padding: '40px 16px 32px', color: 'var(--tg-theme-text-color)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', boxSizing: 'border-box' }}>
      <Konnektik mood="happy" size={150} />
      <div style={{ fontSize: 28, fontWeight: 800, marginTop: 16 }}>{t('success_header')}</div>
      <div style={{ fontSize: 15, color: 'var(--tg-theme-hint-color)', marginTop: 6, maxWidth: 320 }}>
        {pending ? t('bs_pending') : t('bs_confirmed')}
      </div>

      <div style={{ ...card, width: '100%', boxSizing: 'border-box', marginTop: 24, textAlign: 'left' }}>
        <div style={{ fontSize: 22, fontWeight: 800 }}>{when(booking.slot.time)}</div>
        <div style={{ fontSize: 15, marginTop: 4 }}>{serviceName}{info?.price ? ` · ${money(info.price)}` : ''}</div>
        <div style={{ fontSize: 14, color: 'var(--tg-theme-hint-color)', marginTop: 4 }}>
          {[masterName, info?.business, info?.address].filter(Boolean).join(' · ')}
        </div>
      </div>

      <button type="button" onClick={addToCalendar} disabled={calBusy} style={{
        width: '100%', minHeight: 48, marginTop: 10, borderRadius: 14, border: `1.5px solid ${BRAND.accent}`,
        background: 'transparent', color: 'var(--brand-ink, #1D7A46)', fontFamily: 'inherit', fontSize: 16, fontWeight: 700,
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', opacity: calBusy ? 0.6 : 1,
      }}>
        <CalendarIcon />{calBusy ? '…' : t('tg_calendar')}
      </button>
      <div style={{ fontSize: 12, color: 'var(--tg-theme-hint-color)', marginTop: 6, maxWidth: 330 }}>{t('tg_calendar_hint')}</div>

      {home.show && (
        <div style={{ width: '100%', boxSizing: 'border-box', marginTop: 18, padding: 14, borderRadius: 18, background: 'var(--brand-soft, #E9F7EF)', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', position: 'relative' }}>
          <span style={{ width: 46, height: 46, borderRadius: 12, background: '#F5F5F5', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' }}><Logo /></span>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <b style={{ fontSize: 15 }}>{t('tg_home_title')}</b>
            <span style={{ fontSize: 13, color: 'var(--tg-theme-hint-color)', lineHeight: 1.35 }}>{t('tg_home_text')}</span>
          </span>
          <button type="button" onClick={home.add} style={{ height: 34, padding: '0 12px', borderRadius: 10, border: 'none', background: BRAND.accent, color: BRAND.onAccent, fontFamily: 'inherit', fontSize: 14, fontWeight: 800, cursor: 'pointer' }}>{t('tg_home_add')}</button>
          <button type="button" aria-label="×" onClick={home.dismiss} style={{ position: 'absolute', top: 4, right: 6, border: 'none', background: 'none', color: 'var(--tg-theme-hint-color)', fontSize: 16, cursor: 'pointer' }}>×</button>
        </div>
      )}

      {!native && (
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto', paddingTop: 24 }}>
          <PrimaryButton onClick={onGoHome}>{t('bs_my_bookings')}</PrimaryButton>
          {onBookMore && <PrimaryButton variant="soft" onClick={onBookMore}>{t('tg_book_more')}</PrimaryButton>}
        </div>
      )}
    </div>
  );
};

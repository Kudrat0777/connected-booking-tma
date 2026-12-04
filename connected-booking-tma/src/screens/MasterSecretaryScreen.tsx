// Бот-секретарь: мастер подключает бота к своему Telegram, бот отвечает клиентам о записи.
import React, { useEffect, useRef, useState } from 'react';
import { Spinner } from '@telegram-apps/telegram-ui';

import { BrandIcon } from '../components/BrandIcon';
import { card, page } from '../components/ui';
import { BRAND } from '../helpers/brand';
import { useLanguage } from '../helpers/LanguageContext';
import { MASTER_BOT_USERNAME, copyText } from '../helpers/links';
import { SecretarySettings, fetchSecretary, saveSecretary } from '../helpers/secretary';

const tg = (): any => (window as any).Telegram?.WebApp;

const Toggle: React.FC<{ on: boolean; label: string; hint: string; onChange: (v: boolean) => void; first?: boolean }> = ({ on, label, hint, onChange, first }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} style={{
    display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '12px 0', border: 'none', background: 'none',
    borderTop: first ? 'none' : '1px solid rgba(127,127,127,0.15)', fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer',
    color: 'var(--tg-theme-text-color)',
  }}>
    <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 15, fontWeight: 600 }}>{label}</span>
      <span style={{ fontSize: 12, color: 'var(--tg-theme-hint-color)', lineHeight: 1.35 }}>{hint}</span>
    </span>
    <span style={{ width: 50, height: 30, borderRadius: 15, background: on ? BRAND.accent : 'rgba(127,127,127,0.35)', position: 'relative', flex: '0 0 auto', transition: 'background .15s' }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 23 : 3, width: 24, height: 24, borderRadius: 12, background: '#fff', transition: 'left .15s' }} />
    </span>
  </button>
);

const Stat: React.FC<{ value: number; label: string; accent?: boolean }> = ({ value, label, accent }) => (
  <span style={{ padding: '10px 8px', borderRadius: 12, background: 'var(--tg-theme-secondary-bg-color)', display: 'flex', flexDirection: 'column', gap: 2 }}>
    <b style={{ fontSize: 20, color: accent ? 'var(--brand-ink)' : undefined }}>{value}</b>
    <span style={{ fontSize: 11, color: 'var(--tg-theme-hint-color)', lineHeight: 1.25 }}>{label}</span>
  </span>
);

const Step: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => (
  <div style={{ display: 'flex', gap: 10, fontSize: 14, lineHeight: 1.4 }}>
    <b style={{ width: 22, height: 22, borderRadius: 11, background: 'var(--brand-soft)', color: 'var(--brand-ink)', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' }}>{n}</b>
    <span>{children}</span>
  </div>
);

export const MasterSecretaryScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { t } = useLanguage();
  const [data, setData] = useState<SecretarySettings | null>(null);
  const [failed, setFailed] = useState(false);

  const backRef = useRef(onBack);
  backRef.current = onBack;
  useEffect(() => {
    const w = tg();
    if (!w?.BackButton) return undefined;
    const h = () => backRef.current();
    w.BackButton.show();
    w.BackButton.onClick(h);
    w.MainButton?.hide();
    return () => w.BackButton.offClick(h);
  }, []);

  const load = () => fetchSecretary().then(setData).catch(() => setFailed(true));
  useEffect(() => {
    load();
    // Вернулись из настроек Telegram — подтянуть, подключён ли бот
    const w = tg();
    const onActive = () => load();
    w?.onEvent?.('activated', onActive);
    return () => w?.offEvent?.('activated', onActive);
  }, []);

  const save = (patch: Partial<SecretarySettings>) => {
    if (!data) return;
    setData({ ...data, ...patch });
    tg()?.HapticFeedback?.selectionChanged();
    saveSecretary(patch).then(setData).catch(() => { setFailed(true); });
  };

  const copyBot = async () => {
    const ok = await copyText(`@${MASTER_BOT_USERNAME}`);
    const w = tg();
    const m = ok ? t('sec_copied') : `@${MASTER_BOT_USERNAME}`;
    if (w?.showAlert) w.showAlert(m); else alert(m);
  };

  if (failed && !data) {
    return <div style={{ ...page, padding: 24, textAlign: 'center' }}>{t('sec_error')}</div>;
  }
  if (!data) {
    return <div style={{ ...page, display: 'flex', justifyContent: 'center', alignItems: 'center' }}><Spinner size="l" /></div>;
  }

  const connected = data.connected;
  return (
    <div style={{ ...page, padding: '16px 16px 40px', boxSizing: 'border-box' }}>
      <div style={{ ...card, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 44, height: 44, borderRadius: 13, background: 'var(--tg-theme-secondary-bg-color)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <BrandIcon name="bot" size={24} />
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <b style={{ fontSize: 18 }}>{t('sec_title')}</b>
            <span style={{ fontSize: 13, fontWeight: 700, color: connected ? 'var(--brand-ink)' : 'var(--tg-theme-hint-color)' }}>
              {connected ? `● ${t('sec_connected')}` : `○ ${t('sec_not_connected')}`}
            </span>
          </span>
        </div>
        <span style={{ fontSize: 14, lineHeight: 1.45, color: 'var(--tg-theme-hint-color)' }}>{t('sec_about')}</span>
        {connected && !data.can_reply && (
          <span style={{ fontSize: 13, lineHeight: 1.4, padding: '8px 10px', borderRadius: 10, background: 'rgba(255,149,0,0.12)', color: '#B25E00' }}>{t('sec_no_reply')}</span>
        )}
        {connected && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
            <Stat value={data.stats.replies} label={t('sec_stat_replies')} />
            <Stat value={data.stats.bookings} label={t('sec_stat_bookings')} accent />
            <Stat value={data.stats.new_clients} label={t('sec_stat_new')} />
          </div>
        )}
      </div>

      <div style={{ ...card, marginTop: 12, padding: '4px 14px 2px' }}>
        <div style={{ fontSize: 17, fontWeight: 800, margin: '12px 2px 8px' }}>{t('sec_when')}</div>
        <div style={{ display: 'flex', gap: 6, paddingBottom: 12 }}>
          {(['always', 'off_hours'] as const).map((m) => (
            <button key={m} type="button" onClick={() => save({ mode: m })} style={{
              flex: 1, height: 38, borderRadius: 10, border: 'none', fontFamily: 'inherit', fontSize: 14, cursor: 'pointer',
              fontWeight: data.mode === m ? 800 : 600,
              background: data.mode === m ? BRAND.accent : 'var(--tg-theme-secondary-bg-color)',
              color: data.mode === m ? BRAND.onAccent : 'var(--tg-theme-text-color)',
            }}>{t(`sec_mode_${m}`)}</button>
          ))}
        </div>
        <Toggle on={data.answer_booking} label={t('sec_answer')} hint={t('sec_answer_hint')} onChange={(v) => save({ answer_booking: v })} />
        <Toggle on={data.greet_new} label={t('sec_greet')} hint={t('sec_greet_hint')} onChange={(v) => save({ greet_new: v })} />
        <Toggle on={data.quiet_owner} label={t('sec_quiet')} hint={t('sec_quiet_hint')} onChange={(v) => save({ quiet_owner: v })} />
        <Toggle on={data.signature} label={t('sec_sign')} hint={t('sec_sign_hint')} onChange={(v) => save({ signature: v })} />
      </div>

      <div style={{ ...card, marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 17, fontWeight: 800, margin: '0 2px' }}>{connected ? t('sec_how_change') : t('sec_how')}</div>
        <Step n={1}>{t('sec_step1')}</Step>
        <Step n={2}>{t('sec_step2_a')} <b style={{ color: 'var(--brand-ink)' }}>@{MASTER_BOT_USERNAME}</b> {t('sec_step2_b')}</Step>
        <Step n={3}>{t('sec_step3')}</Step>
        <button type="button" onClick={copyBot} style={{
          height: 44, borderRadius: 12, border: 'none', background: 'var(--brand-soft)', color: 'var(--brand-ink)',
          fontFamily: 'inherit', fontSize: 15, fontWeight: 700, cursor: 'pointer',
        }}>{t('sec_copy')} @{MASTER_BOT_USERNAME}</button>
      </div>
      <p style={{ margin: '12px 4px 0', fontSize: 12, lineHeight: 1.45, color: 'var(--tg-theme-hint-color)' }}>{t('sec_privacy')}</p>
    </div>
  );
};

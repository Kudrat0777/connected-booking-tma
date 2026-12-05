// Перенос записи клиентом: новое время к тому же мастеру, а для групп — другое занятие инструктора.
import React, { useEffect, useMemo, useState } from 'react';

import type { Booking } from '../helpers/api';
import { fetchMoveTimes, moveBooking } from '../helpers/api';
import { MyClass, classMove, dayLabel, fetchClassSchedule } from '../helpers/classes';
import { useLanguage } from '../helpers/LanguageContext';
import { fill } from '../helpers/translationsBusiness';
import { useWhen } from '../screens/ClientHomeScreen';
import { PrimaryButton, Sheet, localeFor, tashkent, tgAlert } from './ui';

const haptic = () => (window as any).Telegram?.WebApp?.HapticFeedback?.notificationOccurred('success');
const hint: React.CSSProperties = { fontSize: 13, color: 'var(--tg-theme-hint-color)', lineHeight: 1.45 };
const box: React.CSSProperties = { padding: '12px 14px', borderRadius: 14, backgroundColor: 'var(--tg-theme-secondary-bg-color)' };

export const BookingMoveSheet: React.FC<{ booking: Booking; onClose: () => void; onDone: () => void }> = ({ booking, onClose, onDone }) => {
  const { t, lang } = useLanguage();
  const when = useWhen();
  const [times, setTimes] = useState<string[] | null>(null);
  const [day, setDay] = useState('');
  const [picked, setPicked] = useState('');
  const [left, setLeft] = useState(2);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchMoveTimes(booking.id)
      .then((r) => { setTimes(r.times); setLeft(r.moves_left); setDay(r.times[0] ? tashkent.date(r.times[0]) : ''); })
      .catch(() => setTimes([]));
  }, [booking.id]);

  const days = useMemo(() => {
    const m = new Map<string, string[]>();
    (times || []).forEach((x) => { const d = tashkent.date(x); m.set(d, [...(m.get(d) || []), x]); });
    return m;
  }, [times]);
  const locale = localeFor(lang);

  const go = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      const r = await moveBooking(booking.id, picked);
      haptic();
      tgAlert(r.result === 'requested' ? t('mv_sent') : t('mv_done'));
      onDone();
    } catch (e: any) {
      tgAlert(e?.message || t('mv_err'));
    } finally { setBusy(false); }
  };

  return (
    <Sheet onClose={onClose}>
      <div style={{ fontSize: 22, fontWeight: 800 }}>{t('mv_title')}</div>
      <div style={{ ...box, marginTop: 12 }}>
        <div style={hint}>{t('mv_now')}: <s>{when(booking.slot.time)}</s></div>
        <div style={{ fontSize: 14, marginTop: 2 }}>{[booking.service_name, booking.master_name].filter(Boolean).join(' · ')}</div>
      </div>
      {times === null && <div style={{ ...hint, marginTop: 16 }}>…</div>}
      {times && times.length === 0 && <div style={{ ...hint, marginTop: 16 }}>{t('mv_none')}</div>}
      {times && times.length > 0 && (
        <>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '16px -16px 0', padding: '0 16px 4px' }}>
            {[...days.keys()].map((d) => {
              const on = d === day;
              return (
                <button key={d} type="button" onClick={() => { setDay(d); setPicked(''); }} style={{
                  flex: '0 0 auto', width: 54, height: 62, borderRadius: 14, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
                  backgroundColor: on ? 'var(--brand-accent, #50C878)' : 'var(--tg-theme-secondary-bg-color)',
                  color: on ? 'var(--brand-on-accent, #14261B)' : 'var(--tg-theme-text-color)',
                }}>
                  <span style={{ fontSize: 12 }}>{dayLabel(d, locale, { weekday: 'short' })}</span>
                  <b style={{ fontSize: 18 }}>{Number(d.slice(8))}</b>
                </button>
              );
            })}
          </div>
          <div style={{ fontWeight: 700, margin: '14px 2px 8px' }}>
            {fill(t('mv_free_on'), { day: dayLabel(day, locale, { weekday: 'long', day: 'numeric', month: 'long' }) })}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {(days.get(day) || []).map((x) => (
              <button key={x} type="button" onClick={() => setPicked(x)} aria-pressed={picked === x} style={{
                height: 42, borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 700,
                border: picked === x ? 'none' : '1px solid rgba(127,127,127,.25)',
                backgroundColor: picked === x ? 'var(--brand-accent, #50C878)' : 'var(--tg-theme-bg-color)',
                color: picked === x ? 'var(--brand-on-accent, #14261B)' : 'var(--tg-theme-text-color)',
              }}>{tashkent.time(x)}</button>
            ))}
          </div>
          <div style={{ marginTop: 16 }}>
            <PrimaryButton onClick={go} disabled={!picked} loading={busy}>
              {picked ? fill(t('mv_go'), { when: when(picked) }) : t('mv_title')}
            </PrimaryButton>
          </div>
          <div style={{ ...hint, textAlign: 'center', marginTop: 10 }}>
            {booking.status === 'confirmed'
              ? fill(t('mv_hint_wait'), { master: booking.master_name || '', old: when(booking.slot.time) })
              : t('mv_hint_now')}
            {left === 1 && <><br />{t('mv_last')}</>}
          </div>
        </>
      )}
    </Sheet>
  );
};

type Option = { group: number; date: string; name: string; start: string; free: number | null };

export const ClassMoveSheet: React.FC<{ item: MyClass; onClose: () => void; onDone: () => void }> = ({ item, onClose, onDone }) => {
  const { t, lang } = useLanguage();
  const when = useWhen();
  const [options, setOptions] = useState<Option[] | null>(null);
  const [picked, setPicked] = useState<Option | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchClassSchedule(item.master, 14).then((s) => {
      const list: Option[] = [];
      s.days.forEach((d) => d.sessions.forEach((x) => {
        if (x.my || x.state === 'canceled' || x.state === 'closed') return;
        list.push({ group: x.group, date: d.date, name: x.name, start: x.start,
          free: x.capacity == null ? null : Math.max(0, x.capacity - x.taken) });
      }));
      setOptions(list.slice(0, 12));
    }).catch(() => setOptions([]));
  }, [item.master]);

  const go = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      await classMove(item.group, item.date, picked.group, picked.date);
      haptic();
      onDone();
    } catch (e: any) {
      tgAlert(e?.message || t('mv_err'));
    } finally { setBusy(false); }
  };
  const locale = localeFor(lang);

  return (
    <Sheet onClose={onClose}>
      <div style={{ fontSize: 22, fontWeight: 800 }}>{t('mv_class_title')}</div>
      <div style={{ ...box, marginTop: 12, ...hint }}>{t('mv_now')}: <s>{item.group_name}, {when(item.start)}</s></div>
      <div style={{ fontWeight: 700, margin: '16px 2px 8px' }}>{t('mv_class_list')} · {item.master_name}</div>
      {options === null && <div style={hint}>…</div>}
      {options && options.length === 0 && <div style={hint}>{t('mv_class_none')}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {(options || []).map((o) => {
          const on = picked?.group === o.group && picked.date === o.date;
          const full = o.free === 0;
          return (
            <button key={`${o.group}-${o.date}`} type="button" disabled={full} onClick={() => setPicked(o)} aria-pressed={on} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, cursor: full ? 'default' : 'pointer',
              border: 'none', fontFamily: 'inherit', textAlign: 'left', color: 'inherit', opacity: full ? 0.5 : 1,
              backgroundColor: 'var(--tg-theme-secondary-bg-color)', boxShadow: on ? '0 0 0 2px var(--brand-accent, #50C878)' : 'none',
            }}>
              <span style={{ width: 40, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <b>{Number(o.date.slice(8))}</b>
                <span style={{ fontSize: 11, color: 'var(--tg-theme-hint-color)' }}>{dayLabel(o.date, locale, { weekday: 'short' })}</span>
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>{o.name} · {tashkent.time(o.start)}</b>
              </span>
              <span style={{ fontSize: 13, fontWeight: 700, color: full ? '#FF3B30' : 'var(--brand-ink, #1D7A46)' }}>
                {full ? t('mv_full') : o.free == null ? '' : fill(t('mv_places'), { n: o.free })}
              </span>
            </button>
          );
        })}
      </div>
      {options && options.length > 0 && (
        <>
          <div style={{ marginTop: 16 }}>
            <PrimaryButton onClick={go} disabled={!picked} loading={busy}>
              {picked ? fill(t('mv_go'), { when: when(picked.start) }) : t('mv_class_title')}
            </PrimaryButton>
          </div>
          <div style={{ ...hint, textAlign: 'center', marginTop: 10 }}>{t('mv_class_hint')}</div>
        </>
      )}
    </Sheet>
  );
};

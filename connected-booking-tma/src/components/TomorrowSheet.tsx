// «Окна на завтра»: мастер отмечает свободное время, выбирает клиентов и отправляет предложение.
import React, { useState } from 'react';

import { API_BASE } from '../helpers/api';
import { useLanguage } from '../helpers/LanguageContext';
import { fill, pluralize } from '../helpers/translationsBusiness';
import { useUnsavedGuard } from '../helpers/tgx';
import { Chip, Notice, PrimaryButton, Sheet, fieldLabel, inputStyle, localeFor, tgAlert } from './ui';

export type SlotsOffer = {
  day: string; times: { time: string; on: boolean }[]; idle: number; free: number; late: boolean; sent: number;
  people: { id: number; name: string; last_visit: string; idle: boolean }[]; text: string; max_times: number; hint: boolean;
};
type Audience = 'idle' | 'free' | 'manual';

async function call<T>(method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}/slots-offer/`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.detail || '');
  return data;
}
export const fetchSlotsOffer = () => call<SlotsOffer>();

const hint: React.CSSProperties = { fontSize: 13, color: 'var(--tg-theme-hint-color)', lineHeight: 1.4 };
const rowBtn: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '10px 12px', border: 'none', background: 'none', cursor: 'pointer',
  textAlign: 'left', fontFamily: 'inherit', fontSize: 15, color: 'var(--tg-theme-text-color)', boxSizing: 'border-box',
};
const box: React.CSSProperties = { backgroundColor: 'var(--ct-field)', borderRadius: 14, overflow: 'hidden' };

/** Кружок выбора (одно из) или галочка (несколько). */
const Mark: React.FC<{ on: boolean; square?: boolean }> = ({ on, square }) => (
  <span aria-hidden="true" style={{
    width: 22, height: 22, flex: '0 0 auto', boxSizing: 'border-box', borderRadius: square ? 7 : 11, display: 'flex', alignItems: 'center',
    justifyContent: 'center', fontSize: 13, fontWeight: 800, color: 'var(--brand-on-accent, #14261B)',
    border: on ? 'none' : '2px solid rgba(127,127,127,0.45)', backgroundColor: on ? 'var(--brand-accent, #50C878)' : 'transparent',
  }}>{on ? '✓' : ''}</span>
);

/** Вечерняя подсказка бота «Завтра есть свободное время»: включить или выключить. */
export const SlotsHintSwitch: React.FC<{ on: boolean }> = ({ on: initial }) => {
  const { t } = useLanguage();
  const [on, setOn] = useState(initial);
  const toggle = async () => {
    const next = !on;
    setOn(next);
    try { await call('PATCH', { hint: next }); } catch { setOn(!next); tgAlert(t('so_err')); }
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600, fontSize: 15 }}>{t('so_hint')}</div>
        <div style={hint}>{t('so_hint_s')}</div>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={t('so_hint')} onClick={toggle} style={{
        flex: '0 0 50px', height: 30, borderRadius: 15, border: 'none', padding: 3, cursor: 'pointer', textAlign: 'left',
        backgroundColor: on ? 'var(--brand-accent, #50C878)' : 'rgba(127,127,127,0.35)',
      }}>
        <span style={{ display: 'block', width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', transform: on ? 'translateX(20px)' : 'none', transition: 'transform .15s' }} />
      </button>
    </div>
  );
};

export const TomorrowSheet: React.FC<{ data: SlotsOffer; onClose: () => void; onSent: (count: number) => void }> = ({ data, onClose, onSent }) => {
  const { t, lang } = useLanguage();
  const [times, setTimes] = useState<string[]>(data.times.filter((x) => x.on).map((x) => x.time));
  const [audience, setAudience] = useState<Audience>(data.idle > 0 ? 'idle' : 'free');
  const [people, setPeople] = useState<number[]>([]);
  const [text, setText] = useState(data.text);
  const [busy, setBusy] = useState(false);
  const guard = useUnsavedGuard(!busy && (people.length > 0 || text !== data.text), t);

  const count = audience === 'idle' ? data.idle : audience === 'free' ? data.free : people.length;
  const haptic = () => (window as any).Telegram?.WebApp?.HapticFeedback?.selectionChanged();
  const toggleTime = (x: string) => {
    haptic();
    setTimes((v) => {
      if (v.includes(x)) return v.filter((y) => y !== x);
      if (v.length >= data.max_times) { tgAlert(fill(t('so_max'), { n: data.max_times })); return v; }
      return [...v, x].sort();
    });
  };
  const visit = (iso: string) => new Date(iso).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short', timeZone: 'Asia/Tashkent' });
  const dayText = new Date(`${data.day}T12:00:00`).toLocaleDateString(localeFor(lang), { weekday: 'long', day: 'numeric', month: 'long' });

  const send = async () => {
    setBusy(true);
    try {
      const r = await call<{ count: number }>('POST', { times, audience, people: audience === 'manual' ? people : [], text: text.trim() });
      if (!r.count) throw new Error(t('so_failed')); // Telegram не принял ни одного сообщения
      (window as any).Telegram?.WebApp?.HapticFeedback?.notificationOccurred('success');
      onSent(r.count);
    } catch (e: any) {
      tgAlert(e?.message || t('so_err'));
      setBusy(false);
    }
  };

  const option = (a: Audience, title: string, sub: string, right: string) => (
    <button type="button" role="radio" aria-checked={audience === a} style={rowBtn} onClick={() => { haptic(); setAudience(a); }}>
      <Mark on={audience === a} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 600 }}>{title}</span>
        <span style={{ ...hint, display: 'block' }}>{sub}</span>
      </span>
      <b style={{ color: 'var(--tg-theme-hint-color)' }}>{right}</b>
    </button>
  );

  return (
    <Sheet onClose={() => guard(onClose)}>
      <div style={{ fontSize: 20, fontWeight: 800 }}>{t('so_title')}</div>
      <div style={{ ...hint, marginTop: 2 }}>{dayText}</div>

      {data.times.length === 0 ? <Notice style={{ marginTop: 14 }}>{t('so_no_times')}</Notice> : (
        <>
          <div style={fieldLabel}>{t('so_times')}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {data.times.map((x) => <Chip key={x.time} onCard active={times.includes(x.time)} onClick={() => toggleTime(x.time)}>{x.time}</Chip>)}
          </div>

          {data.free === 0 ? <Notice style={{ marginTop: 14 }}>{t(data.sent ? 'so_nobody_sent' : 'so_nobody')}</Notice> : (
            <>
              <div style={fieldLabel}>{t('so_who')}</div>
              <div style={box} role="radiogroup" aria-label={t('so_who')}>
                {data.idle > 0 && option('idle', t('so_idle'), t('so_idle_s'), String(data.idle))}
                {option('free', t('so_free'), t('so_free_s'), String(data.free))}
                {option('manual', t('so_manual'), t('so_manual_s'), audience === 'manual' && people.length ? String(people.length) : '')}
              </div>
              {audience === 'manual' && (
                <div style={{ ...box, marginTop: 8 }}>
                  {data.people.map((p) => (
                    <button key={p.id} type="button" role="checkbox" aria-checked={people.includes(p.id)} style={rowBtn}
                      onClick={() => { haptic(); setPeople((v) => (v.includes(p.id) ? v.filter((x) => x !== p.id) : [...v, p.id])); }}>
                      <Mark square on={people.includes(p.id)} />
                      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                      <span style={hint}>{visit(p.last_visit)}</span>
                    </button>
                  ))}
                </div>
              )}

              <div style={fieldLabel}>{t('so_text')}</div>
              <textarea aria-label={t('so_text')} value={text} maxLength={1000} rows={2} onChange={(e) => setText(e.target.value)}
                style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.4 }} />
              <div style={{ ...hint, marginTop: 4 }}>{t('so_text_hint')}</div>

            </>
          )}
        </>
      )}

      <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--ct-line)' }}><SlotsHintSwitch on={data.hint} /></div>

      {data.times.length > 0 && data.free > 0 && (
        // Закреплена внизу шторки: список времени и клиентов может быть длинным
        <div style={{ position: 'sticky', bottom: -18, zIndex: 2, margin: '14px -16px -18px', padding: '10px 16px 18px', backgroundColor: 'var(--ct-card)', borderTop: '1px solid var(--ct-line)' }}>
          <PrimaryButton loading={busy} disabled={data.late || !times.length || !count} onClick={send}>
            {fill(t('so_send'), { who: pluralize(lang, count, t('so_clients')) })}
          </PrimaryButton>
          <div style={{ ...hint, marginTop: 6, textAlign: 'center' }}>{t(data.late ? 'so_late' : 'so_rules')}</div>
        </div>
      )}
    </Sheet>
  );
};

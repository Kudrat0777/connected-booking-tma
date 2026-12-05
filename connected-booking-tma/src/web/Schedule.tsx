// «Расписание» инструктора групп: неделя или месяц, заполненность занятий, программа дня,
// панель занятия со списком записавшихся, отмена и возврат занятия.
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { API_BASE, CurrentMaster } from '../helpers/api';
import { ClassDay, ClassSession, PayInfo, RosterRow, attendWindow, fetchRoster, markAttend, paySingle, setSessionCanceled } from '../helpers/classes';
import { Projector } from './Projector';
import { masterShortLink, shareToTelegram } from '../helpers/links';
import { C, addDays, btn, isoDay, localeOf } from './ui';
import { Badge, Body, Card, CloseX, Empty, Seg, TopBar, downloadCsv, money, shortDate, useT } from './kit';

type Week = { from: string; days: ClassDay[] };
type Open = { s: ClassSession; day: ClassDay };
const HOUR = 64;

async function fetchWeek(from: string, days: number): Promise<Week> {
  const res = await fetch(`${API_BASE}/class-manage/week/?from=${from}&days=${days}`);
  if (!res.ok) throw new Error('week');
  return res.json();
}

/** Минуты от полуночи по Ташкенту */
const minutesOf = (iso: string) => {
  const [h, m] = new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).split(':').map(Number);
  return (h % 24) * 60 + m;
};
const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const weekday = (iso: string) => (new Date(`${iso}T12:00:00+05:00`).getUTCDay() + 6) % 7; // 0 = пн
const monday = (iso: string) => addDays(iso, -weekday(iso));

type Kind = 'open' | 'full' | 'past' | 'canceled' | 'closed';
function kindOf(s: ClassSession, now = Date.now()): Kind {
  if (s.state === 'canceled') return 'canceled';
  if (new Date(s.start).getTime() + s.duration * 60000 < now) return 'past';
  if (s.state === 'full') return 'full';
  if (s.state === 'closed') return 'closed';
  return 'open';
}
const LOOK: Record<Kind, React.CSSProperties> = {
  open: { background: C.soft, border: '1px solid #BFE6CE' },
  closed: { background: C.soft, border: '1px solid #BFE6CE' },
  full: { background: C.warnSoft, border: '1px solid #FFD8A8' },
  past: { background: C.page, border: '1px solid transparent' },
  canceled: { background: 'repeating-linear-gradient(135deg, #F7F8FA 0 8px, #EEF0F2 8px 16px)', border: '1px dashed #C9CBD0' },
};

const SessionLabel: React.FC<{ s: ClassSession; compact?: boolean }> = ({ s, compact }) => {
  const { t } = useT();
  const k = kindOf(s);
  if (k === 'canceled') return <span style={{ color: C.red, fontWeight: 700 }}>{t('cs_canceled')}</span>;
  const signed = `👥 ${s.capacity ? `${s.taken}/${s.capacity}` : s.taken}`;
  if (k === 'full') {
    return <span style={{ color: C.warn }}><b>{s.taken}/{s.capacity} · {t('cs_full')}</b>{s.waiting > 0 && !compact && <><br />{t('cs_waiting', { n: s.waiting })}</>}</span>;
  }
  if (k === 'past' && s.came) {
    return <span><b title={t('att_came')}>✓ {s.came}/{s.taken}</b></span>;
  }
  return (
    <span>
      <b title={s.capacity ? t('cs_signed', { a: s.taken, b: s.capacity }) : t('cs_signed_free', { a: s.taken })}>{signed}</b>{s.waiting > 0 && ` · ${t('cs_waiting', { n: s.waiting })}`}
      {!compact && s.capacity ? (
        <span style={{ display: 'block', height: 4, borderRadius: 2, background: '#fff', marginTop: 5 }}>
          <span style={{ display: 'block', width: `${Math.min(100, (100 * s.taken) / s.capacity)}%`, height: 4, borderRadius: 2, background: k === 'past' ? '#A3A6AC' : C.green }} />
        </span>
      ) : null}
    </span>
  );
};

// ---------------- Неделя ----------------

type Slot = { col: number; cols: number; overlaps: ClassSession[] };

/** Раскладка пересекающихся занятий по колонкам: каждое видно и нажимается. */
export const layoutDay = (sessions: ClassSession[]): Map<number, Slot> => {
  const items = sessions
    .map((s) => ({ s, a: minutesOf(s.start), b: minutesOf(s.start) + s.duration }))
    .sort((x, y) => x.a - y.a || y.b - x.b);
  const res = new Map<number, Slot>();
  let cluster: typeof items = [];
  let ends: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const cols = Math.max(1, ends.length);
    cluster.forEach((it) => { const slot = res.get(it.s.group); if (slot) slot.cols = cols; });
    cluster = []; ends = [];
  };
  for (const it of items) {
    if (cluster.length && it.a >= clusterEnd) flush();
    let col = ends.findIndex((e) => e <= it.a);
    if (col < 0) { col = ends.length; ends.push(it.b); } else ends[col] = it.b;
    res.set(it.s.group, { col, cols: 1, overlaps: [] });
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.b);
  }
  flush();
  // Конфликты: два неотменённых занятия одного мастера в одно время
  const live = items.filter((it) => it.s.state !== 'canceled');
  live.forEach((x) => live.forEach((y) => {
    if (x !== y && x.a < y.b && y.a < x.b) res.get(x.s.group)!.overlaps.push(y.s);
  }));
  return res;
};

const WeekGrid: React.FC<{ days: string[]; data: Map<string, ClassDay>; today: string; onOpen: (o: Open) => void; selected: Open | null }> = ({ days, data, today, onOpen, selected }) => {
  const { t, lang } = useT();
  const all = days.flatMap((d) => data.get(d)?.sessions || []);
  const t0 = Math.min(8 * 60, ...all.map((s) => Math.floor(minutesOf(s.start) / 60) * 60));
  const t1 = Math.max(20 * 60, ...all.map((s) => Math.ceil((minutesOf(s.start) + s.duration) / 60) * 60));
  const hours = Array.from({ length: (t1 - t0) / 60 + 1 }, (_, i) => t0 / 60 + i);
  const nowMin = minutesOf(new Date().toISOString());
  const height = ((t1 - t0) / 60) * HOUR;

  return (
    <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex' }}>
        <div style={{ width: 52, flex: '0 0 auto', position: 'relative' }}>
          {hours.slice(0, -1).map((h) => (
            <div key={h} style={{ position: 'absolute', right: 8, top: 70 + (h * 60 - t0) / 60 * HOUR - 7, fontSize: 11, color: C.hint }}>{String(h).padStart(2, '0')}:00</div>
          ))}
        </div>
        {days.map((d) => {
          const day = data.get(d);
          const isToday = d === today;
          const prog = day?.program;
          const label = new Date(`${d}T12:00:00+05:00`).toLocaleDateString(localeOf(lang), { timeZone: 'Asia/Tashkent', weekday: 'short', day: 'numeric', month: 'short' });
          return (
            <div key={d} style={{ flex: 1, minWidth: 0, borderLeft: `1px solid ${C.line}`, background: isToday ? '#FCFEFD' : '#fff' }}>
              <div title={prog?.description || ''} style={{ height: 70, padding: '8px 10px', borderBottom: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', gap: 4, boxSizing: 'border-box', background: isToday ? '#F3FBF6' : '#fff' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: isToday ? C.ink2 : C.ink, whiteSpace: 'nowrap' }}>{label.charAt(0).toUpperCase() + label.slice(1)}{isToday ? ` · ${t('cs_today')}` : ''}</span>
                <span style={{ fontSize: 12, color: C.hint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {day?.sessions.length ? (prog ? `${(prog.special || prog.rule) ? '⭐' : '📘'} ${prog.title}` : '') : t('cs_no_classes')}
                </span>
              </div>
              <div style={{ position: 'relative', height }}>
                {hours.slice(1, -1).map((h) => <div key={h} style={{ position: 'absolute', left: 0, right: 0, top: (h * 60 - t0) / 60 * HOUR, borderTop: '1px solid #F0F1F3' }} />)}
                {isToday && nowMin > t0 && nowMin < t1 && <div style={{ position: 'absolute', left: 0, right: 0, top: (nowMin - t0) / 60 * HOUR, borderTop: `2px solid ${C.red}`, zIndex: 1 }} />}
                {(() => { const slots = layoutDay(day?.sessions || []); return (day?.sessions || []).map((s) => {
                  const start = minutesOf(s.start);
                  const slot = slots.get(s.group) || { col: 0, cols: 1, overlaps: [] };
                  const warn = slot.overlaps.length ? t('cs_overlap', { list: slot.overlaps.map((o) => `«${o.name}» ${hhmm(minutesOf(o.start))}`).join(', ') }) : '';
                  const k = kindOf(s);
                  const on = selected?.s.group === s.group && selected.day.date === d;
                  return (
                    <button key={s.group} type="button" onClick={() => day && onOpen({ s, day })} style={{
                      ...LOOK[k], position: 'absolute', left: slot.cols > 1 ? `calc(3px + (100% - 6px) * ${slot.col} / ${slot.cols})` : 6, width: slot.cols > 1 ? `calc((100% - 6px) / ${slot.cols} - 2px)` : 'calc(100% - 12px)', top: (start - t0) / 60 * HOUR, height: Math.max(30, (s.duration / 60) * HOUR - 4),
                      borderRadius: 10, padding: slot.cols > 1 ? '5px 4px' : '6px 9px', boxSizing: 'border-box', fontSize: 12, lineHeight: 1.35, overflow: 'hidden', textAlign: 'left',
                      cursor: 'pointer', fontFamily: 'inherit', color: C.ink, boxShadow: on ? `0 0 0 2px ${C.ink}` : 'none',
                    }} title={warn || undefined}>
                      {warn && <span aria-label={warn} style={{ position: 'absolute', right: 4, bottom: 4, width: 16, height: 16, borderRadius: 8, background: '#FFF1DC', color: '#B25E00', fontSize: 11, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>!</span>}
                      <b style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: slot.cols > 1 ? 'clip' : 'ellipsis', paddingRight: warn && slot.cols === 1 ? 16 : 0, fontSize: slot.cols > 1 ? 12 : 13 }}>{slot.cols > 1 ? <>{hhmm(start)}<span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</span></> : `${hhmm(start)} ${s.name}`}</b>
                      <SessionLabel s={s} compact={s.duration < 60} />
                    </button>
                  );
                }); })()}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};

// ---------------- Месяц ----------------

const MonthGrid: React.FC<{ first: string; data: Map<string, ClassDay>; today: string; month: number; onOpen: (o: Open) => void }> = ({ first, data, today, month, onOpen }) => {
  const { t } = useT();
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  return (
    <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} style={{ padding: '8px 10px', fontSize: 12, fontWeight: 700, color: C.hint, textTransform: 'uppercase', borderBottom: `1px solid ${C.line}` }}>{t(`wd${i}` as any)}</div>
        ))}
        {cells.map((d) => {
          const day = data.get(d);
          const inMonth = Number(d.slice(5, 7)) === month;
          return (
            <div key={d} style={{ minHeight: 112, padding: 6, borderRight: '1px solid #F0F1F3', borderBottom: '1px solid #F0F1F3', background: d === today ? '#F3FBF6' : '#fff', opacity: inMonth ? 1 : 0.45, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: d === today ? C.ink2 : C.ink, display: 'flex', gap: 4 }}>
                {Number(d.slice(8))}{(day?.program?.special || day?.program?.rule) && <span title={day.program.title}>⭐</span>}
              </span>
              {(day?.sessions || []).map((s) => {
                const k = kindOf(s);
                return (
                  <button key={s.group} type="button" onClick={() => onOpen({ s, day: day as ClassDay })} style={{
                    ...LOOK[k], borderRadius: 6, padding: '3px 6px', fontSize: 11, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: C.ink,
                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                  }}>
                    <b>{hhmm(minutesOf(s.start))}</b> {s.name} · {k === 'canceled' ? '✕' : s.capacity ? `${s.taken}/${s.capacity}` : s.taken}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </Card>
  );
};

// ---------------- Панель занятия ----------------

const SessionDrawer: React.FC<{ me: CurrentMaster; open: Open; onClose: () => void; onChanged: () => void }> = ({ me, open, onClose, onChanged }) => {
  const { t, lang } = useT();
  const { s, day } = open;
  const [rows, setRows] = useState<RosterRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [screen, setScreen] = useState(false);
  const loadRows = useCallback(() => { fetchRoster(s.group, day.date).then(setRows).catch(() => setRows([])); }, [s.group, day.date]);
  useEffect(() => { setRows(null); loadRows(); }, [loadRows, s.state]);
  const win = attendWindow(s);
  const canMark = win.edit && s.state !== 'canceled';
  const mark = async (o: { signup_id?: number; came?: boolean; all?: boolean }) => {
    try { await markAttend(s.group, day.date, o); } catch (e: any) { alert(e?.message || t('err')); }
    loadRows();
    onChanged();
  };

  const k = kindOf(s);
  const start = minutesOf(s.start);
  const when = `${new Date(s.start).toLocaleDateString(localeOf(lang), { timeZone: 'Asia/Tashkent', weekday: 'short', day: 'numeric', month: 'long' })}, ${hhmm(start)}–${hhmm(start + s.duration)}`;
  const active = (rows || []).filter((r) => r.status === 'active');
  const waiting = (rows || []).filter((r) => r.status === 'waiting');
  const badge = k === 'full' ? <Badge kind="orange">{t('ss_full', { n: s.waiting })}</Badge>
    : k === 'canceled' ? <Badge kind="red">{t('ss_canceled')}</Badge>
    : k === 'past' ? <Badge>{t('ss_past')}</Badge>
    : k === 'closed' ? <Badge kind="blue">{t('ss_closed')}</Badge> : <Badge kind="green">{t('ss_open')}</Badge>;

  const toggleCancel = async () => {
    const cancel = k !== 'canceled';
    if (cancel && !window.confirm(t('ss_cancel_q', { n: s.taken + s.waiting }))) return;
    if (!cancel && !window.confirm(t('ss_restore_hint'))) return;
    setBusy(true);
    try { await setSessionCanceled(s.group, day.date, cancel); onChanged(); onClose(); } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };
  const tm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' }) : '');
  const attLabel = (r: RosterRow) => (r.attendance === 'came' ? (r.walk_in ? t('att_walk_in') : r.attend_how === 'qr' ? t('att_by_qr', { t: tm(r.attended_at) }) : t('att_by_you'))
    : r.attendance === 'missed' ? t('att_no') : t('att_not_yet'));
  const csv = () => downloadCsv(`ctime-${s.name}-${day.date}.csv`, [
    ['#', t('c_client'), 'Telegram', 'Телефон', t('c_role'), t('att_came')],
    ...(rows || []).map((r, i) => [i + 1, r.name, r.username ? `@${r.username}` : '', r.phone, r.status === 'active' ? t('ss_active') : t('h_waiting'),
      r.status === 'active' ? attLabel(r) : '']),
  ]);
  const marked = active.some((r) => r.attendance);
  const payLabel = (p: PayInfo) => (p.kind === 'pass'
    ? (p.total == null ? t('pay_unlim', { d: shortDate(p.ends_on, lang) }) : p.left === 1 && !p.charged ? t('pay_last', { b: p.total }) : t('pay_by_pass', { a: p.left ?? 0, b: p.total }))
    : p.paid ? t('pay_single_paid') : t('pay_single'));
  const payKind = (p: PayInfo) => (p.kind === 'pass' ? (p.total != null && (p.left ?? 0) <= 1 && !p.charged ? 'orange' : 'green') : p.paid ? 'blue' : 'red') as 'orange' | 'green' | 'blue' | 'red';
  const hasPay = active.some((r) => r.pay);
  const togglePaid = async (r: RosterRow) => {
    if (!r.pay || r.pay.kind !== 'single') return;
    try { const res = await paySingle(s.group, day.date, r.id, !r.pay.paid); setRows((xs) => (xs || []).map((x) => (x.id === r.id ? { ...x, pay: res.pay } : x))); }
    catch (e: any) { alert(e?.message || t('err')); }
  };
  const came = active.filter((r) => r.attendance === 'came');
  const Row: React.FC<{ r: RosterRow; n?: number }> = ({ r, n }) => {
    const href = r.username ? `https://t.me/${r.username}` : '';
    const on = r.attendance === 'came';
    const showAtt = !n && (canMark || r.attendance);
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid #F0F1F3' }}>
        {!n && canMark ? (
          <button type="button" aria-label={on ? t('att_by_you') : t('att_not_yet')} onClick={() => mark({ signup_id: r.id, came: !on })} style={{
            width: 30, height: 30, borderRadius: 15, flex: '0 0 auto', cursor: 'pointer', fontWeight: 900, fontSize: 15, fontFamily: 'inherit',
            border: on ? 'none' : '2px solid #C9CBD0', background: on ? C.green : 'transparent', color: C.onGreen,
          }}>{on ? '✓' : ''}</button>
        ) : (
          <span style={{ width: 30, height: 30, borderRadius: 15, background: '#E8F1FD', color: '#1F5FAD', fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' }}>{(r.name || '?').slice(0, 1).toUpperCase()}</span>
        )}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', fontSize: 14 }}>
          <b>{r.name || '—'}</b><span style={{ fontSize: 12, color: C.hint }}>{[r.username ? `@${r.username}` : '', r.phone].filter(Boolean).join(' · ')}</span>
        </span>
        {n ? <Badge kind="orange">{t('ss_wait', { n })}</Badge>
          : showAtt ? <Badge kind={on ? (r.walk_in ? 'blue' : 'green') : r.attendance === 'missed' ? 'red' : 'grey'}>{attLabel(r)}</Badge>
          : <Badge kind="green">{t('ss_active')}</Badge>}
        {!n && r.pay && (r.pay.kind === 'single'
          ? <button type="button" title={t('pay_toggle')} onClick={() => togglePaid(r)} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer' }}><Badge kind={payKind(r.pay)}>{payLabel(r.pay)}</Badge></button>
          : <Badge kind={payKind(r.pay)}>{payLabel(r.pay)}</Badge>)}
        {href && <a href={href} target="_blank" rel="noreferrer" title="Telegram" style={{ color: '#2AABEE', textDecoration: 'none', fontSize: 16 }}>✈</a>}
      </div>
    );
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10 }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(20,22,26,.25)' }} />
      <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 480, maxWidth: '100%', background: '#fff', boxShadow: '-10px 0 40px rgba(0,0,0,.12)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 24px', borderBottom: `1px solid ${C.line}`, display: 'flex', gap: 12 }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
            {badge}
            <b style={{ fontSize: 22 }}>{when.charAt(0).toUpperCase() + when.slice(1)}</b>
            <span style={{ fontSize: 14, color: C.hint }}>{[s.name, s.capacity ? t('ss_places', { n: s.capacity }) : '', s.price ? `${money(s.price)} ${t('sum')}` : '', s.address].filter(Boolean).join(' · ')}</span>
          </div>
          <CloseX onClick={onClose} label={t('close')} />
        </div>
        <div style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14, flex: 1, overflowY: 'auto' }}>
          {day.program && (
            <div style={{ padding: 12, borderRadius: 12, background: C.page, fontSize: 13, lineHeight: 1.45 }}>
              {(day.program.special || day.program.rule) ? '⭐' : '📘'} <b>{t('ss_program', { title: day.program.title })}</b>
              {day.program.description && <><br /><span style={{ color: C.hint }}>{day.program.description}</span></>}
            </div>
          )}
          {(canMark || marked) && rows && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {[[t('att_came'), t('att_of', { a: came.length - came.filter((r) => r.walk_in).length, b: active.length - came.filter((r) => r.walk_in).length }), C.soft, C.ink2],
                [t('att_missed'), String(active.filter((r) => r.attendance === 'missed').length), C.redSoft, C.red],
                [t('att_walk'), String(came.filter((r) => r.walk_in).length), '#E8F1FD', '#1F5FAD']].map(([a, b, bg, fg]) => (
                <div key={a} style={{ padding: 10, borderRadius: 12, background: bg, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 12, color: C.hint }}>{a}</span><b style={{ fontSize: 20, color: fg }}>{b}</b>
                </div>
              ))}
            </div>
          )}
          {hasPay && !(canMark || marked) && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {[[t('pay_by_pass_c'), active.filter((r) => r.pay?.kind === 'pass').length, C.soft, C.ink2],
                [t('pay_singles'), active.filter((r) => r.pay?.kind === 'single').length, '#E8F1FD', '#1F5FAD'],
                [t('pay_unpaid'), active.filter((r) => r.pay?.kind === 'single' && !r.pay.paid).length, C.redSoft, C.red]].map(([a, b, bg, fg]) => (
                <div key={a as string} style={{ padding: 10, borderRadius: 12, background: bg as string, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 12, color: C.hint }}>{a}</span><b style={{ fontSize: 20, color: fg as string }}>{b}</b>
                </div>
              ))}
            </div>
          )}
          <b style={{ fontSize: 15 }}>{s.capacity ? t('ss_signed', { a: s.taken, b: s.capacity }) : t('ss_signed_n', { a: s.taken })}</b>
          {rows === null ? <Empty text={t('loading')} /> : rows.length === 0 ? <Empty text={t('ss_empty')} /> : (
            <div>
              {active.map((r) => <Row key={r.id} r={r} />)}
              {waiting.map((r, i) => <Row key={r.id} r={r} n={i + 1} />)}
            </div>
          )}
          {canMark && active.some((r) => r.attendance !== 'came') && (
            <button type="button" style={{ ...btn('line', 36), alignSelf: 'flex-start' }} onClick={() => mark({ all: true })}>{t('att_mark_all')}</button>
          )}
          {canMark && <span style={{ fontSize: 12, color: C.hint, lineHeight: 1.45 }}>{t('att_edit_hint')}</span>}
        </div>
        <div style={{ padding: '16px 24px 22px', borderTop: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={{ ...btn('line', 42), flex: 1 }} disabled={!rows?.length} onClick={csv}>{t('ss_csv')}</button>
            {win.qr && k !== 'canceled' && <button type="button" style={{ ...btn('green', 42), flex: 1 }} onClick={() => setScreen(true)}>{t('att_qr_screen')}</button>}
            {k !== 'past' && k !== 'canceled' && !win.qr && (
              <button type="button" style={{ ...btn('line', 42), flex: 1 }}
                onClick={() => shareToTelegram(masterShortLink(me), t('ss_invite_text', { name: s.name, when }))}>{t('ss_invite')}</button>
            )}
          </div>
          {new Date(s.start).getTime() > Date.now() && (k === 'canceled' ? (
            <>
              <button type="button" style={btn('green', 44)} disabled={busy} onClick={toggleCancel}>{t('ss_restore')}</button>
              <span style={{ fontSize: 12, color: C.hint, textAlign: 'center' }}>{t('ss_restore_hint')}</span>
            </>
          ) : (
            <>
              <button type="button" style={btn('red', 44)} disabled={busy} onClick={toggleCancel}>{t('ss_cancel')}</button>
              <span style={{ fontSize: 12, color: C.hint, textAlign: 'center' }}>{t('ss_cancel_hint', { a: s.taken, b: s.waiting })}</span>
            </>
          ))}
        </div>
      </div>
      {screen && <Projector group={s.group} date={day.date} studio={me.business?.name || me.name} title={`${s.name} · ${hhmm(start)}`}
        program={day.program?.title || ''} onClose={() => { setScreen(false); loadRows(); onChanged(); }} />}
    </div>
  );
};

// ---------------- Раздел ----------------

export const ScheduleSection: React.FC<{ me: CurrentMaster; onGroups: () => void; onPauses: () => void }> = ({ me, onGroups, onPauses }) => {
  const { t, lang } = useT();
  const today = isoDay(new Date());
  const [view, setView] = useState<'week' | 'month'>('week');
  const [anchor, setAnchor] = useState(monday(today));
  const [data, setData] = useState<Map<string, ClassDay> | null>(null);
  const [open, setOpen] = useState<Open | null>(null);

  // Неделя — с понедельника; месяц — 6 недель от понедельника перед первым числом
  const monthOf = (iso: string) => `${iso.slice(0, 7)}-01`;
  const first = view === 'week' ? anchor : monday(monthOf(anchor));
  const span = view === 'week' ? 7 : 42;
  const load = useCallback(() => {
    fetchWeek(first, span).then((w) => setData(new Map(w.days.map((d) => [d.date, d])))).catch(() => setData(new Map()));
  }, [first, span]);
  useEffect(() => {
    setData(null);
    load();
    const timer = window.setInterval(load, 60000); // записи из Telegram появляются сами
    return () => window.clearInterval(timer);
  }, [load]);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(anchor, i)), [anchor]);
  const move = (dir: number) => {
    if (view === 'week') setAnchor(addDays(anchor, dir * 7));
    else {
      const [y, m] = anchor.split('-').map(Number);
      const d = new Date(Date.UTC(y, m - 1 + dir, 1));
      setAnchor(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`);
    }
  };
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00+05:00`).toLocaleDateString(localeOf(lang), { timeZone: 'Asia/Tashkent', ...o });
  const title = view === 'week'
    ? `${fmt(days[0], { day: 'numeric', month: 'short' })} – ${fmt(days[6], { day: 'numeric', month: 'short' })}`
    : fmt(anchor, { month: 'long', year: 'numeric' });

  // Сводка по неделе и «сегодня» (или ближайший день с занятиями)
  const weekSessions = days.flatMap((d) => data?.get(d)?.sessions || []);
  const live = weekSessions.filter((s) => s.state !== 'canceled');
  const cap = live.filter((s) => s.capacity).reduce((a, s) => a + (s.capacity || 0), 0);
  const capTaken = live.filter((s) => s.capacity).reduce((a, s) => a + s.taken, 0);
  const focus = data ? [...data.values()].filter((d) => d.date >= today && d.sessions.length).sort((a, b) => a.date.localeCompare(b.date))[0] : undefined;

  return (
    <>
      <TopBar title={t('schedule')}>
        <span style={{ display: 'flex', gap: 4 }}>
          <button type="button" style={btn('line', 32)} onClick={() => move(-1)}>‹</button>
          <button type="button" style={btn('line', 32)} onClick={() => setAnchor(view === 'week' ? monday(today) : monthOf(today))}>{title}</button>
          <button type="button" style={btn('line', 32)} onClick={() => move(1)}>›</button>
        </span>
        <Seg items={[{ key: 'week', label: t('week') }, { key: 'month', label: t('month') }]} value={view}
          onChange={(v) => { setView(v); setAnchor(v === 'week' ? monday(today) : monthOf(today)); }} />
        <span style={{ flex: 1 }} />
        <button type="button" style={btn('line', 36)} onClick={onPauses}>{t('cs_pause')}</button>
        <button type="button" style={btn('green', 38)} onClick={onGroups}>{t('cs_add_group')}</button>
      </TopBar>
      <Body>
        {!data ? <Card style={{ flex: 1 }}><Empty text={t('loading')} /></Card>
          : view === 'week' ? <WeekGrid days={days} data={data} today={today} onOpen={setOpen} selected={open} />
          : <MonthGrid first={first} data={data} today={today} month={Number(anchor.slice(5, 7))} onOpen={setOpen} />}
        {view === 'week' && (
          <div style={{ width: 290, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {focus && (
              <Card>
                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <b style={{ fontSize: 15 }}>{t(focus.date === today ? 'cs_today_title' : 'cs_next_title', { day: fmt(focus.date, { weekday: 'short', day: 'numeric', month: 'long' }) })}</b>
                  {focus.program && (
                    <div style={{ padding: '10px 12px', borderRadius: 12, background: C.page, fontSize: 13, lineHeight: 1.45 }}>
                      {(focus.program.special || focus.program.rule) ? '⭐' : '📘'} <b>{focus.program.title}</b>
                      {focus.program.description && <><br /><span style={{ color: C.hint }}>{focus.program.description}</span></>}
                    </div>
                  )}
                  {focus.sessions.map((s) => (
                    <button key={s.group} type="button" onClick={() => setOpen({ s, day: focus })} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', color: C.ink }}>
                      <b>{hhmm(minutesOf(s.start))}</b><span style={{ flex: 1 }}>{s.name}</span>
                      {s.state === 'canceled' ? <Badge kind="red">{t('cs_canceled')}</Badge>
                        : <Badge kind={s.state === 'full' ? 'orange' : 'green'}>{s.capacity ? `${s.taken}/${s.capacity}` : s.taken}</Badge>}
                    </button>
                  ))}
                  {focus.sessions.some((s) => s.waiting > 0) && <span style={{ fontSize: 12, color: C.hint }}>{t('cs_waitlist_hint')}</span>}
                </div>
              </Card>
            )}
            <Card>
              <div style={{ padding: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12, color: C.hint }}>
                {[[String(live.reduce((a, s) => a + s.taken, 0)), t('cs_week_signups')], [cap ? `${Math.round((100 * capTaken) / cap)}%` : '—', t('cs_week_fill')],
                  [String(live.reduce((a, s) => a + s.waiting, 0)), t('cs_week_waiting')], [String(weekSessions.length - live.length), t('cs_week_canceled')]].map(([a, b]) => (
                  <span key={b}><b style={{ display: 'block', fontSize: 22, color: C.ink }}>{a}</b>{b}</span>
                ))}
              </div>
            </Card>
            <Card>
              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                <b style={{ fontSize: 15 }}>{t('cs_legend')}</b>
                {(['open', 'full', 'past', 'canceled'] as Kind[]).map((k) => (
                  <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ ...LOOK[k], width: 18, height: 12, borderRadius: 4, boxSizing: 'border-box' }} />{t(`lg_${k}` as any)}</span>
                ))}
                <span>{t('lg_special')}</span>
              </div>
            </Card>
          </div>
        )}
      </Body>
      {open && <SessionDrawer me={me} open={open} onClose={() => setOpen(null)} onChanged={load} />}
    </>
  );
};

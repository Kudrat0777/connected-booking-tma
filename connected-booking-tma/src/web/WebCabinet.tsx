// Веб-кабинет на компьютере: вход через Telegram, календарь салона, записи на подтверждение,
// карточка записи с историей клиента и новая запись по звонку. Данные — те же API, что в Telegram.
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import {
  CurrentMaster, CustomerDetail, SalonBooking, SalonColumn, SalonDay, Service, Slot, confirmBooking, createManualBooking,
  fetchCurrentMaster, fetchCustomer, fetchCustomers, fetchSalonDay, fetchServices, fetchSlotsForService, rejectBooking,
  saveCustomerNote, API_BASE, Customer, fetchMoveTimes, rescheduleBooking,
} from '../helpers/api';
import { useLanguage } from '../helpers/LanguageContext';
import { CLASS_FIRST } from '../helpers/professions';
import { WebLogin } from './WebLogin';
import { ClientsSection } from './Clients';
import { ServicesSection } from './Services';
import { StatsSection } from './Stats';
import { LinksSection } from './Links';
import { TeamSection } from './Team';
import { ScheduleSection } from './Schedule';
import { GroupsSection } from './Groups';
import { ProgramsSection } from './Programs';
import { PassesSection } from './Passes';
import { SettingsSection } from './Settings';
import { BroadcastsSection } from './Broadcasts';
import { C, Logo, TONES, addDays, btn, dayTitle, hm, isoDay, localeOf } from './ui';
import { WebKey, wt } from './texts';

type Ref = { b: SalonBooking; m: SalonColumn; date: string };
type Section = 'calendar' | 'bookings' | 'clients' | 'masters' | 'services' | 'stats' | 'links' | 'schedule' | 'groups' | 'programs' | 'passes' | 'settings' | 'broadcasts';
type Preset = { client: Customer; masterId?: number | null; serviceId?: number | null };
const HOUR = 58;

function useT() {
  const { lang } = useLanguage();
  return { lang, t: (k: WebKey, v?: Record<string, string | number>) => wt(lang, k, v) };
}

// ---------------- Каркас ----------------

export const WebCabinet: React.FC = () => {
  const [me, setMe] = useState<CurrentMaster | null | undefined>(undefined);
  const load = useCallback(() => { fetchCurrentMaster().then(setMe).catch(() => setMe(null)); }, []);
  useEffect(load, [load]);

  if (me === undefined) return <div style={{ minHeight: '100vh', background: C.page }} />;
  if (me === null) return <WebLogin onLoggedIn={load} />;
  return <Shell me={me} onLogout={() => setMe(null)} onReload={load} />;
};

const NAV: { key: Section; icon: string }[] = [
  { key: 'calendar', icon: 'M4 6.5h16v13H4z M4 10.5h16M8.5 4v4M15.5 4v4' },
  { key: 'bookings', icon: 'M5 6h14M5 12h14M5 18h9' },
  { key: 'clients', icon: 'M7 21a5 5 0 0 1 10 0 M12 13a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' },
  { key: 'masters', icon: 'M4 20a6 6 0 0 1 12 0 M10 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' },
  { key: 'services', icon: 'M4 5h7v7H4z M13 5h7v7h-7z M4 14h7v6H4z M13 14h7v6h-7z' },
  { key: 'broadcasts', icon: 'M3 11l18-7-7 18-2-8z' },
  { key: 'stats', icon: 'M5 20V11M12 20V5M19 20v-7' },
  { key: 'links', icon: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z' },
  { key: 'settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19 12l2-1-2-4-2 .5-1.5-1.2L15 4h-4l-.5 2.3L9 7.5 7 7l-2 4 2 1-.1 1.5L5 15l2 4 2-.5 1.5 1.2.5 2.3h4l.5-2.3 1.5-1.2 2 .5 2-4-2-1z' },
];

// Инструктор групп: расписание, ученики, группы, программы; записи и услуги — только если есть услуги
const CLASS_NAV: { key: Section; icon: string }[] = [
  { key: 'schedule', icon: 'M4 6.5h16v13H4z M4 10.5h16M8.5 4v4M15.5 4v4' },
  { key: 'clients', icon: 'M7 21a5 5 0 0 1 10 0 M12 13a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' },
  { key: 'groups', icon: 'M4 20a6 6 0 0 1 12 0 M10 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M17 11a3 3 0 1 0 0-6' },
  { key: 'programs', icon: 'M5 6h14M5 12h14M5 18h9' },
  { key: 'passes', icon: 'M3 7h18v10H3z M3 11h18 M7 15h3' },
  { key: 'broadcasts', icon: 'M3 11l18-7-7 18-2-8z' },
  { key: 'calendar', icon: 'M8 7V3m8 4V3M4 11h16M5 21h14a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1z' },
  { key: 'bookings', icon: 'M5 6h14M5 12h14M5 18h9' },
  { key: 'services', icon: 'M4 5h7v7H4z M13 5h7v7h-7z M4 14h7v6H4z M13 14h7v6h-7z' },
  { key: 'stats', icon: 'M5 20V11M12 20V5M19 20v-7' },
  { key: 'links', icon: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z' },
  { key: 'settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19 12l2-1-2-4-2 .5-1.5-1.2L15 4h-4l-.5 2.3L9 7.5 7 7l-2 4 2 1-.1 1.5L5 15l2 4 2-.5 1.5 1.2.5 2.3h4l.5-2.3 1.5-1.2 2 .5 2-4-2-1z' },
];

const Shell: React.FC<{ me: CurrentMaster; onLogout: () => void; onReload: () => void }> = ({ me, onLogout, onReload }) => {
  const { t, lang } = useT();
  // Салон с командой: владелец и админ видят всех; инструктор групп — расписание, ученики, группы, программы
  const team = (me.role === 'owner' || me.role === 'admin') && me.business?.kind === 'team';
  const classFirst = !!me.profession && CLASS_FIRST.has(me.profession as any);
  const [section, setSection] = useState<Section>(classFirst ? 'schedule' : 'calendar');
  const [preset, setPreset] = useState<Preset | null>(null);
  const [hasServices, setHasServices] = useState(false);
  const [intent, setIntent] = useState<'' | 'new_group' | 'pause'>('');
  useEffect(() => { if (classFirst) fetchServices(me.id).then((l) => setHasServices(l.length > 0)).catch(() => undefined); }, [classFirst, me.id]);
  const nav = classFirst
    ? CLASS_NAV.filter((n) => !['calendar', 'bookings', 'services'].includes(n.key) || hasServices)
    : NAV.filter((n) => n.key !== 'masters' || team);
  const go = (s: Section, why: typeof intent = '') => { setIntent(why); setSection(s); };
  const [date, setDate] = useState(isoDay(new Date()));
  const [view, setView] = useState<'day' | 'week'>('day');
  const [week, setWeek] = useState<SalonDay[]>([]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Ref | null>(null);
  const [creating, setCreating] = useState(false);

  // День + шесть следующих: календарь недели и список «Ждут подтверждения»
  const reload = useCallback(() => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(view === 'week' ? date : isoDay(new Date()), i));
    const want = view === 'day' && !days.includes(date) ? [date, ...days] : days;
    Promise.all(want.map((d) => fetchSalonDay(d).catch(() => null))).then((list) => {
      setWeek(list.filter((x): x is SalonDay => !!x));
    });
  }, [date, view]);
  useEffect(() => {
    reload();
    const timer = window.setInterval(reload, 30000); // новые записи из Telegram появляются сами
    return () => window.clearInterval(timer);
  }, [reload]);

  const today = week.find((d) => d.date === date) || null;
  const pending = useMemo(() => week.flatMap((d) => d.masters.flatMap((m) =>
    m.bookings.filter((b) => b.status === 'pending').map((b) => ({ b, m, date: d.date })))), [week]);
  const business = week[0]?.business || me.business?.name || me.name;
  const role = t(me.role === 'owner' ? 'role_owner' : me.role === 'admin' ? 'role_admin' : 'role_master');

  const act = async (fn: () => Promise<unknown>) => {
    try { await fn(); } catch { alert(t('err')); }
    setOpen(null);
    reload();
  };
  const logout = async () => {
    await fetch(`${API_BASE}/web/logout/`, { method: 'POST' }).catch(() => null);
    onLogout();
  };

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.ink, display: 'flex', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <aside style={{ width: 240, flex: '0 0 auto', background: '#fff', borderRight: `1px solid ${C.line}`, padding: '18px 14px', display: 'flex', flexDirection: 'column', gap: 4, position: 'sticky', top: 0, height: '100vh', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px 16px' }}>
          {me.business?.kind === 'team' && me.business.logo_url
            ? <img src={me.business.logo_url} alt="" style={{ width: 36, height: 36, borderRadius: 10, objectFit: 'cover', flex: '0 0 auto' }} />
            : <span style={{ width: 36, height: 36, borderRadius: 10, background: C.page, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Logo /></span>}
          <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <b style={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{business}</b>
            <span style={{ fontSize: 12, color: C.hint }}>{[me.city, team && today ? `${t('masters')}: ${today.masters.length}` : ''].filter(Boolean).join(' · ')}</span>
          </span>
        </div>
        {nav.map((n) => {
          const active = n.key === section;
          return (
            <button key={n.key} type="button" onClick={() => go(n.key)} style={{
                display: 'flex', alignItems: 'center', gap: 12, height: 40, padding: '0 12px', borderRadius: 10, border: 'none',
                background: active ? C.soft : 'transparent', color: active ? C.ink2 : C.ink, fontFamily: 'inherit',
                fontSize: 15, fontWeight: active ? 700 : 500, cursor: 'pointer', textAlign: 'left',
              }}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={n.icon} /></svg>
              {t(classFirst && n.key === 'clients' ? 'students' : n.key)}
              {n.key === 'bookings' && pending.length > 0 && (
                <span style={{ marginLeft: 'auto', minWidth: 22, height: 22, borderRadius: 11, background: '#FF9500', color: '#fff', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{pending.length}</span>
              )}
            </button>
          );
        })}
        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 8px', borderTop: `1px solid ${C.line}` }}>
          <span style={{ width: 32, height: 32, borderRadius: 16, background: '#E8F1FD', color: '#1F5FAD', fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {me.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', fontSize: 13, minWidth: 0 }}>
            <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me.name.split(' ')[0]}</b>
            <span style={{ color: C.hint }}>{role}</span>
          </span>
          <button type="button" onClick={logout} style={{ marginLeft: 'auto', border: 'none', background: 'none', color: C.hint, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>{t('logout')}</button>
        </div>
      </aside>

      {section === 'schedule' && <main style={MAIN}><ScheduleSection me={me} onGroups={() => go('groups', 'new_group')} onPauses={() => go('programs', 'pause')} /></main>}
      {section === 'groups' && <main style={MAIN}><GroupsSection key={intent} startNew={intent === 'new_group'} /></main>}
      {section === 'passes' && <main style={MAIN}><PassesSection /></main>}
      {section === 'broadcasts' && <main style={MAIN}><BroadcastsSection me={me} classFirst={classFirst} /></main>}
      {section === 'settings' && <main style={MAIN}><SettingsSection me={me} team={team} classFirst={classFirst} onSaved={onReload} onGroups={() => go('groups')} /></main>}
      {section === 'programs' && <main style={MAIN}><ProgramsSection key={intent} openPause={intent === 'pause'} /></main>}
      {section === 'clients' && <main style={MAIN}><ClientsSection me={me} team={team} classFirst={classFirst} onBook={(c) => setPreset({ client: c, masterId: c.last_master_id, serviceId: c.last_service_id })} /></main>}
      {section === 'services' && <main style={MAIN}><ServicesSection me={me} team={team} classFirst={classFirst} /></main>}
      {section === 'stats' && <main style={MAIN}><StatsSection team={team} classFirst={classFirst} /></main>}
      {section === 'links' && <main style={MAIN}><LinksSection me={me} team={team} onChanged={onReload} /></main>}
      {section === 'masters' && team && <main style={MAIN}><TeamSection me={me} onCalendar={() => setSection('calendar')} /></main>}
      {(section === 'calendar' || section === 'bookings') && <main style={MAIN}>
        <div style={{ height: 64, padding: '0 24px', display: 'flex', alignItems: 'center', gap: 14, borderBottom: `1px solid ${C.line}`, background: '#fff', position: 'sticky', top: 0, zIndex: 2 }}>
          <b style={{ fontSize: 20 }}>{t(section)}</b>
          {section === 'calendar' && (
            <>
              <span style={{ display: 'flex', gap: 4, marginLeft: 8 }}>
                <button type="button" style={btn('line', 32)} onClick={() => setDate(addDays(date, view === 'week' ? -7 : -1))}>‹</button>
                <button type="button" style={btn('line', 32)} onClick={() => setDate(isoDay(new Date()))}>
                  {date === isoDay(new Date()) ? `${t('today')}, ` : ''}{dayTitle(date, localeOf(lang))}
                </button>
                <button type="button" style={btn('line', 32)} onClick={() => setDate(addDays(date, view === 'week' ? 7 : 1))}>›</button>
              </span>
              <span style={{ display: 'flex', padding: 3, borderRadius: 10, background: C.page, fontSize: 13, fontWeight: 600 }}>
                {(['day', 'week'] as const).map((v) => (
                  <button key={v} type="button" onClick={() => setView(v)} style={{ padding: '5px 12px', borderRadius: 8, border: 'none', background: view === v ? '#fff' : 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>{t(v)}</button>
                ))}
              </span>
            </>
          )}
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`🔍 ${t('search')}`} style={{
            marginLeft: 'auto', height: 36, width: 260, borderRadius: 10, border: 'none', background: C.page, padding: '0 12px', fontFamily: 'inherit', fontSize: 14,
          }} />
          <button type="button" style={btn('green', 38)} onClick={() => setCreating(true)}>{t('new_booking')}</button>
        </div>

        <div style={{ flex: 1, display: 'flex', gap: 16, padding: '16px 20px', minHeight: 0 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {section === 'calendar' && view === 'day' && <DayGrid day={today} query={query} onOpen={(b, m) => setOpen({ b, m, date })} />}
            {section === 'calendar' && view === 'week' && <WeekGrid days={week.slice(0, 7)} query={query} onOpen={setOpen} />}
            {section === 'bookings' && <PendingList items={pending} big onOpen={setOpen} onConfirm={(id) => act(() => confirmBooking(id))} onReject={(id) => act(() => rejectBooking(id))} />}
          </div>
          {section === 'calendar' && (
            <div style={{ width: 280, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <PendingList items={pending} onOpen={setOpen} onMore={() => setSection('bookings')} onConfirm={(id) => act(() => confirmBooking(id))} onReject={(id) => act(() => rejectBooking(id))} />
              {today && (
                <div style={{ padding: 12, borderRadius: 14, background: '#fff', border: `1px solid ${C.line}`, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12, color: C.hint }}>
                  <span><b style={{ display: 'block', fontSize: 20, color: C.ink }}>{today.summary.total}</b>{t('day_total')}</span>
                  <span><b style={{ display: 'block', fontSize: 20, color: C.ink }}>{today.summary.pending}</b>{t('day_pending')}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </main>}

      {open && <BookingDrawer item={open} onClose={() => setOpen(null)}
        masters={today?.masters?.length ? today.masters : [open.m]}
        onMoved={() => { setOpen(null); reload(); }}
        onConfirm={() => act(() => confirmBooking(open.b.id))}
        onReject={() => { if (window.confirm(t('reject_q'))) act(() => rejectBooking(open.b.id)); }} />}
      {creating && today && <NewBooking day={today} onClose={() => setCreating(false)} onCreated={() => { setCreating(false); reload(); }} />}
      {preset && week[0] && <NewBooking day={week.find((d) => d.date === isoDay(new Date())) || week[0]} preset={preset} onClose={() => setPreset(null)} onCreated={() => { setPreset(null); reload(); }} />}
    </div>
  );
};

const MAIN: React.CSSProperties = { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' };

// ---------------- Календарь ----------------

const matches = (b: SalonBooking, q: string) =>
  !q || `${b.client_name} ${b.client_phone} ${b.service}`.toLowerCase().includes(q.trim().toLowerCase());

const Block: React.FC<{ b: SalonBooking; tone: string; dim: boolean; style: React.CSSProperties; onClick: () => void }> = ({ b, tone, dim, style, onClick }) => {
  const { t } = useT();
  const pend = b.status === 'pending';
  return (
    <button type="button" onClick={onClick} style={{
      ...style, boxSizing: 'border-box', borderRadius: 10, padding: '5px 9px', overflow: 'hidden', textAlign: 'left', cursor: 'pointer',
      fontFamily: 'inherit', fontSize: 12, lineHeight: 1.3, color: C.ink, opacity: dim ? 0.25 : 1,
      background: pend ? C.warnSoft : tone, border: pend ? '1.5px dashed #FF9500' : '1px solid transparent',
    }}>
      <b style={{ fontSize: 13 }}>{hm(b.start)} {b.client_name}</b><br />
      <span style={{ color: '#4A4D53' }}>{b.service}</span>
      {pend && <><br /><span style={{ color: C.warn, fontWeight: 700 }}>{t('st_pending').toLowerCase()}</span></>}
    </button>
  );
};

const DayGrid: React.FC<{ day: SalonDay | null; query: string; onOpen: (b: SalonBooking, m: SalonColumn) => void }> = ({ day, query, onOpen }) => {
  const { t } = useT();
  if (!day) return <div style={{ height: 400, background: '#fff', borderRadius: 16, border: `1px solid ${C.line}` }} />;
  const starts = day.masters.flatMap((m) => [m.working?.start, ...m.bookings.map((b) => b.start)]).filter((x): x is number => x != null);
  const ends = day.masters.flatMap((m) => [m.working?.end, ...m.bookings.map((b) => b.end)]).filter((x): x is number => x != null);
  const from = Math.min(9, ...starts.map((s) => Math.floor(s / 60)));
  const to = Math.max(21, ...ends.map((e) => Math.ceil(e / 60)));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const top = 46;
  const now = new Date();
  const nowMin = day.date === isoDay(now)
    ? Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', hour12: false }).format(now)) * 60
      + Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', minute: '2-digit' }).format(now))
    : null;
  const y = (min: number) => top + ((min - from * 60) * HOUR) / 60;
  const cols = day.masters.length;

  return (
    <div style={{ background: '#fff', borderRadius: 16, border: `1px solid ${C.line}`, padding: 12, overflowX: 'auto' }}>
      <div style={{ position: 'relative', height: top + hours.length * HOUR + 10, minWidth: 64 + cols * 180 }}>
        {hours.map((h) => (
          <React.Fragment key={h}>
            <div style={{ position: 'absolute', left: 0, top: y(h * 60) - 8, width: 56, textAlign: 'right', fontSize: 12, color: C.hint }}>{hm(h * 60)}</div>
            <div style={{ position: 'absolute', left: 64, right: 0, top: y(h * 60), height: 1, background: C.line }} />
          </React.Fragment>
        ))}
        {day.masters.map((m, i) => {
          const left = `calc(64px + (100% - 64px) * ${i} / ${cols})`;
          const width = `calc((100% - 64px) / ${cols} - 8px)`;
          const tone = TONES[i % TONES.length];
          return (
            <React.Fragment key={m.id}>
              <div style={{ position: 'absolute', left, width, top: 0, height: 38, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 30, height: 30, borderRadius: 10, background: tone, fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{m.name[0]}</span>
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <b style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</b>
                  <span style={{ fontSize: 11, color: C.hint }}>{m.day_off ? t('day_off') : m.working ? `${hm(m.working.start)}–${hm(m.working.end)}` : t('no_schedule')}</span>
                </span>
              </div>
              {m.working && (
                <div style={{ position: 'absolute', left, width, top: y(m.working.start), height: y(m.working.end) - y(m.working.start), background: 'rgba(80,200,120,0.05)', borderRadius: 8 }} />
              )}
              {m.bookings.map((b) => (
                <Block key={b.id} b={b} tone={tone} dim={!matches(b, query)} onClick={() => onOpen(b, m)}
                  style={{ position: 'absolute', left, width, top: y(b.start) + 1, height: Math.max(26, y(b.end) - y(b.start) - 3) }} />
              ))}
            </React.Fragment>
          );
        })}
        {nowMin != null && nowMin >= from * 60 && nowMin <= to * 60 && (
          <>
            <div style={{ position: 'absolute', left: 58, right: 0, top: y(nowMin), height: 2, background: '#E0533D' }} />
            <div style={{ position: 'absolute', left: 54, top: y(nowMin) - 4, width: 10, height: 10, borderRadius: 5, background: '#E0533D' }} />
          </>
        )}
      </div>
    </div>
  );
};

const WeekGrid: React.FC<{ days: SalonDay[]; query: string; onOpen: (r: Ref) => void }> = ({ days, query, onOpen }) => {
  const { t, lang } = useT();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(days.length, 1)}, minmax(150px, 1fr))`, gap: 8, overflowX: 'auto' }}>
      {days.map((d) => {
        const items = d.masters.flatMap((m, i) => m.bookings.map((b) => ({ b, m, i }))).sort((a, b) => a.b.start - b.b.start);
        return (
          <div key={d.date} style={{ background: '#fff', borderRadius: 14, border: `1px solid ${C.line}`, padding: 10, display: 'flex', flexDirection: 'column', gap: 6, minHeight: 300 }}>
            <b style={{ fontSize: 14 }}>{dayTitle(d.date, localeOf(lang))}</b>
            <span style={{ fontSize: 12, color: C.hint }}>{d.summary.total} {t('day_total')}{d.summary.pending ? ` · ${d.summary.pending} ${t('day_pending')}` : ''}</span>
            {items.length === 0 && <span style={{ fontSize: 12, color: C.hint }}>{t('nothing')}</span>}
            {items.map(({ b, m, i }) => (
              <Block key={b.id} b={b} tone={TONES[i % TONES.length]} dim={!matches(b, query)} onClick={() => onOpen({ b, m, date: d.date })}
                style={{ width: '100%', minHeight: 48 }} />
            ))}
          </div>
        );
      })}
    </div>
  );
};

const PendingList: React.FC<{
  items: Ref[]; big?: boolean; onOpen: (r: Ref) => void; onConfirm: (id: number) => void; onReject: (id: number) => void;
  onMore?: () => void;
}> = ({ items, big, onOpen, onConfirm, onReject, onMore }) => {
  const { t, lang } = useT();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: big ? 640 : undefined }}>
      {!big && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <b style={{ fontSize: 16 }}>{t('pending')}</b>
          {items.length > 0 && <span style={{ padding: '2px 8px', borderRadius: 999, background: C.warnSoft, color: C.warn, fontSize: 12, fontWeight: 800 }}>{items.length}</span>}
        </div>
      )}
      {items.length === 0 && <span style={{ fontSize: 13, color: C.hint }}>{t('none_pending')}</span>}
      {(big ? items : items.slice(0, 6)).map(({ b, m, date }) => (
        <div key={b.id} style={{ padding: 12, borderRadius: 14, background: '#fff', border: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button type="button" onClick={() => onOpen({ b, m, date })} style={{ border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: C.ink }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <b style={{ fontSize: 14 }}>{b.client_name}</b>
              <span style={{ fontSize: 12, color: C.hint }}>{dayTitle(date, localeOf(lang))}, {hm(b.start)}</span>
            </span>
            <span style={{ fontSize: 13, color: C.hint }}>{b.service} · {m.name}</span>
          </button>
          <span style={{ display: 'flex', gap: 6 }}>
            <button type="button" style={{ ...btn('green', 32), flex: 1 }} onClick={() => onConfirm(b.id)}>{t('confirm')}</button>
            <button type="button" style={{ ...btn('red', 32), flex: 1 }} onClick={() => onReject(b.id)}>{t('reject')}</button>
          </span>
        </div>
      ))}
      {!big && items.length > 6 && onMore && (
        <button type="button" onClick={onMore} style={{ ...btn('line', 36) }}>{t('bookings')}: +{items.length - 6} →</button>
      )}
    </div>
  );
};

// ---------------- Карточка записи ----------------

const BookingDrawer: React.FC<{ item: Ref; masters: SalonColumn[]; onClose: () => void; onConfirm: () => void; onReject: () => void; onMoved: () => void }> = ({ item, masters, onClose, onConfirm, onReject, onMoved }) => {
  const { t, lang } = useT();
  const { b, m, date } = item;
  const [client, setClient] = useState<(CustomerDetail & { note?: string }) | null>(null);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(true);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    if (!b.client_key) return;
    fetchCustomer(b.client_key).then((c) => { setClient(c as any); setNote((c as any).note || ''); }).catch(() => setClient(null));
  }, [b.client_key]);

  const weeks = client?.last_visit ? Math.round((Date.now() - new Date(client.last_visit).getTime()) / (7 * 864e5)) : null;
  const tgLink = client?.username ? `https://t.me/${client.username}` : client?.telegram_id ? `tg://user?id=${client.telegram_id}` : '';

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10 }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(20,22,26,.25)' }} />
      <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 460, maxWidth: '100%', background: '#fff', boxShadow: '-10px 0 40px rgba(0,0,0,.12)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 24px', borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ alignSelf: 'flex-start', padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 800,
              background: b.status === 'pending' ? C.warnSoft : C.soft, color: b.status === 'pending' ? C.warn : C.ink2 }}>
              {t(b.status === 'pending' ? 'st_pending' : 'st_confirmed')}
            </span>
            <b style={{ fontSize: 22 }}>{dayTitle(date, localeOf(lang))}, {hm(b.start)}–{hm(b.end)}</b>
            <span style={{ fontSize: 14, color: C.hint }}>{b.service} · {b.end - b.start} {t('minutes')} · {t('master')} {m.name}</span>
          </div>
          <button type="button" aria-label={t('close')} onClick={onClose} style={{ border: 'none', background: 'none', fontSize: 22, color: C.hint, cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto', flex: 1 }}>
          {b.move_to && (
            <div style={{ padding: '10px 12px', borderRadius: 12, background: C.warnSoft, color: C.warn, fontSize: 13, fontWeight: 600 }}>
              {t('mvw_waiting', { when: whenLabel(b.move_to, lang) })}
            </div>
          )}
          {moving && <MoveBlock b={b} m={m} masters={masters} onCancel={() => setMoving(false)} onDone={onMoved} />}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 48, height: 48, borderRadius: 16, background: '#E8F1FD', color: '#1F5FAD', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{(b.client_name || '?')[0]}</span>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <b style={{ fontSize: 16 }}>{client?.name || b.client_name}</b>
              <span style={{ fontSize: 13, color: C.hint }}>{[b.client_phone || client?.phone, client?.username ? `@${client.username}` : ''].filter(Boolean).join(' · ')}</span>
            </span>
          </div>
          {client && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, fontSize: 12, color: C.hint }}>
              <span style={{ padding: 10, borderRadius: 12, background: C.bg }}><b style={{ display: 'block', fontSize: 18, color: C.ink }}>{client.visits}</b>{t('visits')}</span>
              <span style={{ padding: 10, borderRadius: 12, background: C.bg }}><b style={{ display: 'block', fontSize: 18, color: C.ink }}>{client.cancelled}</b>{t('cancels')}</span>
              <span style={{ padding: 10, borderRadius: 12, background: C.bg }}><b style={{ display: 'block', fontSize: 18, color: C.ink }}>{weeks != null ? `${weeks} ${lang === 'uz' ? 'hafta' : lang === 'en' ? 'wk' : 'нед.'}` : '—'}</b>{t('weeks_since')}</span>
            </div>
          )}
          {client && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: 14 }}>{t('note')}</b>
              <textarea value={note} placeholder={t('note_ph')} onChange={(e) => { setNote(e.target.value); setSaved(false); }} rows={3}
                style={{ padding: '10px 12px', borderRadius: 12, border: `1px solid ${C.line}`, background: C.bg, fontFamily: 'inherit', fontSize: 14, resize: 'vertical' }} />
              {!saved && <button type="button" style={{ ...btn('line', 34), alignSelf: 'flex-start' }}
                onClick={() => saveCustomerNote(b.client_key, note).then(() => setSaved(true)).catch(() => alert(t('err')))}>{t('save')}</button>}
            </div>
          )}
          {client && client.history.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: 14 }}>{t('history')}</b>
              {client.history.slice(0, 8).map((h) => (
                <span key={h.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13 }}>
                  <span>{new Date(h.time).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short' })} · {h.service}</span>
                  <span style={{ color: C.hint }}>{h.master}</span>
                </span>
              ))}
            </div>
          )}
          {b.source && <span style={{ fontSize: 12, color: C.hint }}>{t('source')}: {b.source}</span>}
        </div>
        <div style={{ padding: '16px 24px 22px', borderTop: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {b.status === 'pending' && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" style={{ ...btn('green', 46), flex: 1 }} onClick={onConfirm}>{t('confirm')}</button>
              <button type="button" style={{ ...btn('red', 46), flex: 1 }} onClick={onReject}>{t('reject')}</button>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            {!moving && <button type="button" style={{ ...btn('line', 42), flex: 1 }} onClick={() => setMoving(true)}>{t('mvw_btn')}</button>}
            {b.status !== 'pending' && <button type="button" style={{ ...btn('red', 42), flex: 1 }} onClick={onReject}>{t('reject')}</button>}
            {tgLink && <a href={tgLink} target="_blank" rel="noreferrer" style={{ ...btn('line', 42), flex: 1, textDecoration: 'none' }}>✈ {t('write_tg')}</a>}
            {(b.client_phone || client?.phone) && <a href={`tel:${b.client_phone || client?.phone}`} style={{ ...btn('line', 42), flex: 1, textDecoration: 'none' }}>{t('call')}</a>}
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------------- Перенос записи ----------------

const whenLabel = (iso: string, lang: string) => new Date(iso).toLocaleString(localeOf(lang), {
  timeZone: 'Asia/Tashkent', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const tashDay = (iso: string) => new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Tashkent' }).slice(0, 10);
const tashTime = (iso: string) => new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Tashkent' }).slice(11, 16);

const MoveBlock: React.FC<{ b: SalonBooking; m: SalonColumn; masters: SalonColumn[]; onCancel: () => void; onDone: () => void }> = ({ b, m, masters, onCancel, onDone }) => {
  const { t, lang } = useT();
  const [masterId, setMasterId] = useState(m.id);
  const [serviceId, setServiceId] = useState<number | null>(b.service_id);
  const [times, setTimes] = useState<string[] | null>(null);
  const [day, setDay] = useState('');
  const [picked, setPicked] = useState('');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (masterId === m.id) { setServiceId(b.service_id); return; }
    setServiceId(null);
    fetchServices(masterId).then((l) => setServiceId(l.find((x) => x.name.trim().toLowerCase() === b.service.trim().toLowerCase())?.id ?? 0))
      .catch(() => setServiceId(0));
  }, [masterId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setPicked(''); setTimes(null);
    if (!serviceId) return;
    fetchMoveTimes(b.id, serviceId === b.service_id ? undefined : serviceId)
      .then((r) => { setTimes(r.times); setDay((d) => (r.times.some((x) => tashDay(x) === d) ? d : r.times[0] ? tashDay(r.times[0]) : '')); })
      .catch(() => setTimes([]));
  }, [serviceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const days = useMemo(() => [...new Set((times || []).map(tashDay))], [times]);
  const dayTimes = (times || []).filter((x) => tashDay(x) === day);
  const save = async () => {
    if (!picked || !serviceId) return;
    setBusy(true);
    try {
      await rescheduleBooking(b.id, picked, serviceId === b.service_id ? undefined : serviceId, notify);
      onDone();
    } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };
  const sel: React.CSSProperties = { height: 42, borderRadius: 12, border: `1px solid ${C.line}`, padding: '0 10px', fontFamily: 'inherit', fontSize: 14, background: '#fff', width: '100%' };
  const lbl: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: C.hint, display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 0 };

  return (
    <div data-testid="move-block" style={{ padding: 16, borderRadius: 16, border: `2px solid ${C.green}`, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <b style={{ fontSize: 16 }}>{t('mvw_title')}</b>
      <div style={{ display: 'flex', gap: 8 }}>
        {masters.length > 1 && (
          <label style={lbl}>{t('mvw_master')}
            <select style={sel} value={masterId} onChange={(e) => setMasterId(Number(e.target.value))}>
              {masters.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
        )}
        <label style={lbl}>{t('mvw_day')}
          <select style={sel} value={day} onChange={(e) => { setDay(e.target.value); setPicked(''); }} disabled={!days.length}>
            {days.map((d) => <option key={d} value={d}>{dayTitle(d, localeOf(lang))}</option>)}
          </select>
        </label>
      </div>
      {serviceId === 0 && <span style={{ fontSize: 13, color: C.red }}>{t('mvw_no_service', { s: b.service })}</span>}
      {times === null && !!serviceId && <span style={{ fontSize: 13, color: C.hint }}>…</span>}
      {times && !dayTimes.length && <span style={{ fontSize: 13, color: C.hint }}>{t('mvw_none')}</span>}
      {dayTimes.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
          {dayTimes.map((x) => (
            <button key={x} type="button" aria-pressed={picked === x} onClick={() => setPicked(x)} style={{
              height: 38, borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 700,
              border: picked === x ? 'none' : `1px solid ${C.line}`, background: picked === x ? C.green : '#fff', color: picked === x ? C.onGreen : C.ink,
            }}>{tashTime(x)}</button>
          ))}
        </div>
      )}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, cursor: 'pointer' }}>
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> {t('mvw_notify')}
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={!picked || busy} style={{ ...btn('green', 42), flex: 1, opacity: picked ? 1 : 0.5 }} onClick={save}>
          {picked ? t('mvw_go', { when: whenLabel(picked, lang) }) : t('mvw_title')}
        </button>
        <button type="button" style={btn('line', 42)} onClick={onCancel}>{t('mvw_cancel')}</button>
      </div>
      {notify && <span style={{ fontSize: 12, color: C.hint, lineHeight: 1.45 }}>{t('mvw_hint')}</span>}
    </div>
  );
};

// ---------------- Новая запись ----------------

const NewBooking: React.FC<{ day: SalonDay; preset?: Preset; onClose: () => void; onCreated: () => void }> = ({ day, preset, onClose, onCreated }) => {
  const { t, lang } = useT();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Customer[]>([]);
  const [client, setClient] = useState<Customer | null>(preset?.client || null);
  const [newName, setNewName] = useState('');
  const [masterId, setMasterId] = useState(
    day.masters.find((m) => m.id === preset?.masterId)?.id ?? day.masters.find((m) => m.id === day.my_master_id)?.id ?? day.masters[0]?.id);
  const [services, setServices] = useState<Service[]>([]);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [date, setDate] = useState(day.date);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [picked, setPicked] = useState<Slot | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2 || client) { setFound([]); return undefined; }
    const timer = window.setTimeout(() => fetchCustomers({ q, scope: 'team' }).then((l) => setFound(l.slice(0, 5))).catch(() => setFound([])), 250);
    return () => window.clearTimeout(timer);
  }, [q, client]);
  useEffect(() => {
    if (!masterId) return;
    setServiceId(null);
    fetchServices(masterId).then((l) => {
      setServices(l);
      const want = l.find((s) => s.id === preset?.serviceId);
      if (want) setServiceId(want.id); else if (l.length === 1) setServiceId(l[0].id);
    }).catch(() => setServices([]));
  }, [masterId]);
  useEffect(() => {
    setPicked(null);
    if (!serviceId) { setSlots(null); return; }
    fetchSlotsForService(serviceId).then((all) => setSlots(all.filter((s) => !s.is_booked && isoDay(new Date(s.time)) === date))).catch(() => setSlots([]));
  }, [serviceId, date]);

  const time = (s: Slot) => new Date(s.time).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
  const phoneLike = /^[+\d\s()-]{5,}$/.test(q.trim());
  const name = client?.name || newName.trim() || (!phoneLike ? q.trim() : '');
  const phone = client?.phone || (phoneLike ? q.trim() : '');
  const ready = !!picked && !!serviceId && !!name;

  const save = async () => {
    if (!ready || !picked) return;
    setBusy(true);
    try {
      await createManualBooking(picked.id != null ? picked.id : { serviceId: serviceId as number, time: picked.time }, name, phone, client?.key);
      onCreated();
    } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };

  const label: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: C.hint };
  const field: React.CSSProperties = { height: 44, borderRadius: 12, border: `1px solid ${C.line}`, padding: '0 12px', fontFamily: 'inherit', fontSize: 15, background: '#fff', width: '100%', boxSizing: 'border-box' };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 60 }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(20,22,26,.25)' }} />
      <div style={{ position: 'relative', width: 620, maxWidth: 'calc(100% - 32px)', maxHeight: 'calc(100vh - 100px)', overflowY: 'auto', background: '#fff', borderRadius: 22, boxShadow: '0 20px 60px rgba(0,0,0,.18)', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 12, boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><b style={{ fontSize: 22 }}>{t('nb_title')}</b>
          <button type="button" aria-label={t('close')} onClick={onClose} style={{ border: 'none', background: 'none', fontSize: 22, color: C.hint, cursor: 'pointer' }}>×</button></div>
        <span style={label}>{t('nb_client')}</span>
        {client ? (
          <div style={{ ...field, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderColor: C.green }}>
            <span><b>{client.name}</b> · {client.phone}</span>
            <button type="button" onClick={() => { setClient(null); setQ(''); }} style={{ border: 'none', background: 'none', color: C.hint, cursor: 'pointer', fontSize: 18 }}>×</button>
          </div>
        ) : (
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('nb_phone')} style={{ ...field, borderColor: C.green }} />
        )}
        {!client && found.length > 0 && (
          <div style={{ marginTop: -6, borderRadius: 12, border: `1px solid ${C.line}`, overflow: 'hidden', fontSize: 14 }}>
            {found.map((c) => (
              <button key={c.key} type="button" onClick={() => setClient(c)} style={{ width: '100%', padding: '10px 14px', border: 'none', borderBottom: `1px solid ${C.line}`, background: C.bg, display: 'flex', justifyContent: 'space-between', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14 }}>
                <span><b>{c.name}</b> · {c.phone}</span><span style={{ color: C.hint }}>{c.visits} {t('visits')}</span>
              </button>
            ))}
          </div>
        )}
        {!client && phoneLike && (
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('nb_name')} style={field} />
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={label}>{t('nb_master')}</span>
            <select value={masterId} onChange={(e) => setMasterId(Number(e.target.value))} style={field}>
              {day.masters.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select></label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={label}>{t('nb_service')}</span>
            <select value={serviceId ?? ''} onChange={(e) => setServiceId(Number(e.target.value) || null)} style={field}>
              <option value="">—</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}{s.duration ? ` · ${s.duration} ${t('minutes')}` : ''}</option>)}
            </select></label>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={label}>{t('nb_time')} · {dayTitle(date, localeOf(lang))}</span>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
            <button type="button" style={btn('line', 30)} onClick={() => setDate(addDays(date, -1))}>‹</button>
            <button type="button" style={btn('line', 30)} onClick={() => setDate(addDays(date, 1))}>›</button>
          </span>
        </div>
        {serviceId && slots && slots.length === 0 && <span style={{ fontSize: 13, color: C.hint }}>{t('nb_no_time')}</span>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8 }}>
          {(slots || []).map((s) => {
            const on = picked?.time === s.time;
            return <button key={s.time} type="button" onClick={() => setPicked(s)} style={{ height: 36, borderRadius: 10, border: `1px solid ${on ? C.ink : C.line}`, background: on ? C.green : '#fff', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{time(s)}</button>;
          })}
        </div>
        <span style={{ fontSize: 13, color: C.hint }}>{t('nb_info')}</span>
        <button type="button" disabled={!ready || busy} onClick={save} style={{ ...btn('green', 50), fontSize: 16, opacity: ready ? 1 : 0.5 }}>
          {busy ? '…' : picked ? t('nb_save', { time: time(picked) }) : t('nb_pick')}
        </button>
      </div>
    </div>
  );
};

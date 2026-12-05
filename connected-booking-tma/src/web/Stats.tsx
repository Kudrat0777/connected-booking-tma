// Раздел «Статистика»: салон или мастер (записи) либо групповые занятия инструктора.
import React, { useEffect, useState } from 'react';

import { API_BASE } from '../helpers/api';
import { ClassAnalytics, fetchClassAnalytics } from '../helpers/classes';
import { sourceLabel } from '../helpers/links';
import { C, btn } from './ui';
import { Avatar, Body, Card, CardTitle, Empty, Seg, Stat, Table, TopBar, downloadCsv, money, selectStyle, shortDate, useT } from './kit';

type TeamStats = {
  period: 'week' | 'month' | 'quarter'; scope: 'team' | 'master' | 'me'; from: string; to: string;
  earned: number; prev_earned: number; visits: number; prev_visits: number; average_check: number;
  expected: number; upcoming: number; rejected: number; prev_rejected: number; cancel_rate: number; moved?: number;
  days: { date: string; visits: number; revenue: number }[];
  masters: { id: number; name: string; avatar_url: string; is_active: boolean; visits: number; revenue: number }[];
  sources: { source: string; visits: number; bookings: number }[];
  top_services: { name: string; count: number; revenue: number }[];
};

export async function fetchTeamStats(period: string, master = 0): Promise<TeamStats> {
  const res = await fetch(`${API_BASE}/stats/?period=${period}${master ? `&master=${master}` : ''}`);
  if (!res.ok) throw new Error('stats');
  return res.json();
}

const compact = (n: number, lang: string) => {
  if (n >= 1e6) return `${(n / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ${lang === 'en' ? 'M' : lang === 'uz' ? 'mln' : 'млн'}`;
  return money(n);
};

const pct = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);

/** Столбики по дням (или неделям) с подсказкой при наведении */
const Bars: React.FC<{ items: { label: string; value: number; tip: string }[]; tick: (i: number) => boolean }> = ({ items, tick }) => {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...items.map((x) => x.value));
  return (
    <div style={{ position: 'relative', height: 220, display: 'flex', gap: items.length > 40 ? 2 : 6, alignItems: 'flex-end', padding: '24px 16px 0' }}>
      {items.map((x, i) => (
        <span key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
          style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span style={{ width: '100%', height: `${Math.max(x.value ? 3 : 1, (x.value / max) * 160)}px`, borderRadius: '5px 5px 2px 2px', background: hover === i ? C.ink2 : x.value ? C.green : C.line }} />
          <span style={{ fontSize: 10, color: C.hint, height: 12, whiteSpace: 'nowrap' }}>{tick(i) ? x.label : ''}</span>
        </span>
      ))}
      {hover != null && (
        <span style={{ position: 'absolute', top: 0, left: `clamp(0px, calc(${((hover + 0.5) / items.length) * 100}% - 80px), calc(100% - 170px))`, padding: '6px 10px', borderRadius: 8, background: C.ink, color: '#fff', fontSize: 12, lineHeight: 1.4, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
          {items[hover].tip}
        </span>
      )}
    </div>
  );
};

const SourcesTable: React.FC<{ rows: { source: string; visits: number | null; bookings: number }[] }> = ({ rows }) => {
  const { t, tg } = useT();
  if (!rows.length) return <Empty text={t('no_data')} />;
  return (
    <Table cols={[t('c_source'), t('c_visits_l'), t('c_bookings'), t('c_conv')]} widths={['minmax(0, 1.6fr)', '80px', '70px', '80px']} rowHeight={44}
      rows={rows} rowKey={(r) => r.source}
      render={(r) => [sourceLabel(r.source, tg), r.visits ? String(r.visits) : '—', <b>{r.bookings}</b>,
        r.visits ? <b style={{ color: C.ink2 }}>{Math.round((100 * r.bookings) / r.visits)}%</b> : '']} />
  );
};

// ---------------- Записи: салон или мастер ----------------

const BookingStats: React.FC<{ team: boolean }> = ({ team }) => {
  const { t, lang } = useT();
  const [period, setPeriod] = useState<TeamStats['period']>('month');
  const [master, setMaster] = useState(0);
  const [team_, setTeam] = useState<TeamStats['masters']>([]);
  const [d, setD] = useState<TeamStats | null>(null);

  useEffect(() => {
    setD(null);
    fetchTeamStats(period, master).then((s) => { setD(s); if (s.scope === 'team') setTeam(s.masters); }).catch(() => setD(null));
  }, [period, master]);

  const earnedDelta = d ? pct(d.earned, d.prev_earned) : null;
  const visitsDelta = d ? d.visits - d.prev_visits : 0;
  const weekly = d && d.days.length > 31;
  const bars = !d ? [] : weekly
    ? Array.from({ length: Math.ceil(d.days.length / 7) }, (_, i) => d.days.slice(i * 7, i * 7 + 7)).map((w) => {
      const v = w.reduce((s, x) => s + x.visits, 0); const r = w.reduce((s, x) => s + x.revenue, 0);
      return { label: shortDate(w[0].date, lang), value: v, tip: `${shortDate(w[0].date, lang)} – ${shortDate(w[w.length - 1].date, lang)}: ${v} · ${money(r)} ${t('sum')}` };
    })
    : d.days.map((x) => ({ label: String(Number(x.date.slice(8))), value: x.visits, tip: `${shortDate(x.date, lang)}: ${x.visits} · ${money(x.revenue)} ${t('sum')}` }));
  const avg = d && d.days.length ? (d.visits / d.days.length).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) : '0';
  const maxRevenue = Math.max(1, ...(d?.masters || []).map((m) => m.revenue));

  const exportCsv = () => d && downloadCsv(`ctime-stats-${d.from}-${d.to}.csv`, [
    ['Дата', t('k_visits'), t('c_revenue')], ...d.days.map((x) => [x.date, x.visits, x.revenue]),
    [], [t('c_master'), t('k_visits'), t('c_revenue')], ...d.masters.map((m) => [m.name, m.visits, m.revenue]),
    [], [t('c_service'), t('c_count'), t('c_revenue')], ...d.top_services.map((s) => [s.name, s.count, s.revenue]),
  ]);

  return (
    <>
      <TopBar title={t('stats')} sub={d ? `${shortDate(d.from, lang)} – ${shortDate(d.to, lang)}` : ''}>
        <Seg items={[{ key: 'week', label: t('p_week') }, { key: 'month', label: t('p_month') }, { key: 'quarter', label: t('p_quarter') }]} value={period} onChange={setPeriod} />
        {team && team_.length > 1 && (
          <select value={master} onChange={(e) => setMaster(Number(e.target.value))} style={selectStyle} aria-label={t('c_master')}>
            <option value={0}>{t('whole')}</option>
            {team_.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        )}
        <button type="button" style={btn('line', 36)} disabled={!d} onClick={exportCsv}>{t('csv')}</button>
      </TopBar>
      <Body>
        {!d ? <Card style={{ flex: 1 }}><Empty text={t('loading')} /></Card> : (
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              <Stat label={t('k_earned')} value={compact(d.earned, lang)} sub={earnedDelta != null ? `${earnedDelta >= 0 ? '▲' : '▼'} ${Math.abs(earnedDelta)}% ${t('vs_prev')}` : undefined} good={earnedDelta == null ? null : earnedDelta >= 0} />
              <Stat label={t('k_expected')} value={compact(d.expected, lang)} sub={t('k_expected_sub', { n: d.upcoming })} />
              <Stat label={t('k_visits')} value={String(d.visits)} sub={d.prev_visits || d.visits ? `${visitsDelta >= 0 ? '▲' : '▼'} ${Math.abs(visitsDelta)} ${t('vs_prev')}` : undefined} good={visitsDelta >= 0} />
              <Stat label={t('k_avg')} value={money(d.average_check)} />
              <Stat label={t('k_cancels')} value={`${d.cancel_rate}%`} sub={t('k_cancels_sub', { n: d.rejected }) + (d.moved ? ` · ${t('k_moved', { n: d.moved })}` : '')} good={d.rejected <= d.prev_rejected} />
            </div>
            <div style={{ display: 'flex', gap: 16, alignItems: 'stretch' }}>
              <Card style={{ flex: 1.6, minWidth: 0, paddingBottom: 12 }}>
                <CardTitle title={t('by_day')} sub={t('by_day_sub', { avg })} />
                <Bars items={bars} tick={(i) => (weekly ? true : bars.length <= 7 || i % 3 === 0)} />
              </Card>
              {d.scope === 'team' && d.masters.length > 1 && (
                <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                  <CardTitle title={t('masters_t')} />
                  <Table cols={[t('c_master'), t('k_visits'), t('c_revenue'), '']} widths={['minmax(0, 1fr)', '60px', '100px', '80px']} rowHeight={44}
                    rows={d.masters} rowKey={(m) => m.id} onRow={(m) => setMaster(m.id)}
                    render={(m) => [<><Avatar name={m.name} size={28} url={m.avatar_url} /><b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</b></>,
                      String(m.visits), compact(m.revenue, lang),
                      <span style={{ flex: 1, height: 8, borderRadius: 4, background: C.page }}><span style={{ display: 'block', width: `${(100 * m.revenue) / maxRevenue}%`, height: 8, borderRadius: 4, background: C.green }} /></span>]} />
                </Card>
              )}
            </div>
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
              <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}><CardTitle title={t('sources_t')} /><SourcesTable rows={d.sources} /></Card>
              <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                <CardTitle title={t('top_t')} />
                {d.top_services.length ? (
                  <Table cols={[t('c_service'), t('c_count'), t('c_revenue')]} widths={['minmax(0, 1.6fr)', '70px', '110px']} rowHeight={44}
                    rows={d.top_services} rowKey={(s) => s.name} render={(s) => [<b>{s.name}</b>, String(s.count), `${compact(s.revenue, lang)} ${t('sum')}`]} />
                ) : <Empty text={t('no_data')} />}
              </Card>
            </div>
          </div>
        )}
      </Body>
    </>
  );
};

// ---------------- Групповые занятия ----------------

const ClassStats: React.FC = () => {
  const { t, lang } = useT();
  const [period, setPeriod] = useState<ClassAnalytics['period']>('month');
  const [d, setD] = useState<ClassAnalytics | null>(null);
  const [visits, setVisits] = useState<Record<string, number>>({});

  useEffect(() => {
    setD(null);
    fetchClassAnalytics(period).then(setD).catch(() => setD(null));
    // Переходы по ссылкам считаются одинаково для всех; берём их из общей статистики
    fetchTeamStats(period === 'half' ? 'quarter' : period).then((s) => setVisits(Object.fromEntries(s.sources.map((x) => [x.source, x.visits])))).catch(() => setVisits({}));
  }, [period]);

  const delta = d ? d.signups - d.prev_signups : 0;
  const bars = (d?.bars || []).map((b) => ({
    label: b.start === b.end ? shortDate(b.start, lang) : shortDate(b.start, lang),
    value: b.count, tip: `${shortDate(b.start, lang)}${b.start !== b.end ? ` – ${shortDate(b.end, lang)}` : ''}: ${b.count}`,
  }));
  const exportCsv = () => d && downloadCsv(`ctime-classes-${d.from}-${d.to}.csv`, [
    [t('c_group'), t('c_sessions'), t('c_avg'), t('k_fill')], ...d.groups.map((g) => [`${g.name} ${g.start}`, g.sessions, g.avg, g.fill ?? '']),
    [], ['Период', t('k_signups')], ...d.bars.map((b) => [`${b.start} – ${b.end}`, b.count]),
  ]);

  return (
    <>
      <TopBar title={t('stats')} sub={d ? `${shortDate(d.from, lang)} – ${shortDate(d.to, lang)}` : ''}>
        <Seg items={[{ key: 'week', label: t('p_week') }, { key: 'month', label: t('p_month') }, { key: 'half', label: t('p_half') }]} value={period} onChange={setPeriod} />
        <button type="button" style={btn('line', 36)} disabled={!d} onClick={exportCsv}>{t('csv')}</button>
      </TopBar>
      <Body>
        {!d ? <Card style={{ flex: 1 }}><Empty text={t('loading')} /></Card> : (
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              <Stat label={t('k_signups')} value={String(d.signups)} sub={d.prev_signups || d.signups ? `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} ${t('vs_prev')}` : undefined} good={delta >= 0} />
              <Stat label={t('k_students')} value={String(d.students)} sub={t('k_newcomers', { n: d.newcomers })} />
              <Stat label={t('k_fill')} value={d.fill != null ? `${d.fill}%` : '—'} />
              <Stat label={t('k_held')} value={String(d.held)} sub={t('k_held_sub', { n: d.canceled })} />
              {d.attendance != null && <Stat label={t('k_attendance')} value={`${d.attendance}%`} sub={t('k_attendance_sub', { n: d.missed })} />}
              {!!d.passes_sold && <Stat label={t('k_passes')} value={String(d.passes_sold)} sub={t('k_passes_sub', { s: money(d.passes_revenue || 0) })} />}
            </div>
            <div style={{ display: 'flex', gap: 16, alignItems: 'stretch' }}>
              <Card style={{ flex: 1.4, minWidth: 0, paddingBottom: 12 }}>
                <CardTitle title={t('signups_by')} />
                <Bars items={bars} tick={() => true} />
              </Card>
              <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                <CardTitle title={t('groups_t')} />
                {d.groups.length ? (
                  <Table cols={[t('c_group'), t('c_sessions'), t('c_avg'), t('k_fill')]} widths={['minmax(0, 1.5fr)', '64px', '80px', '110px']} rowHeight={44}
                    rows={d.groups} rowKey={(g) => g.id}
                    render={(g) => [<span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><b>{g.name}</b><span style={{ fontSize: 12, color: C.hint }}>{g.start}{g.capacity ? ` · ${g.capacity}` : ''}</span></span>,
                      String(g.sessions), String(g.avg), g.fill != null ? <b style={{ color: g.fill >= 70 ? C.ink2 : C.ink }}>{g.fill}%</b> : '—']} />
                ) : <Empty text={t('no_data')} />}
              </Card>
            </div>
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
              <Card style={{ flex: 1.3, minWidth: 0, overflow: 'hidden' }}>
                <CardTitle title={t('sources_t')} />
                <SourcesTable rows={(() => {
                  const keys = new Set([...d.sources.map((s) => s.source || 'direct'), ...Object.keys(visits)]);
                  return [...keys].map((k) => ({ source: k, visits: visits[k] ?? null, bookings: d.sources.find((s) => (s.source || 'direct') === k)?.count || 0 }))
                    .sort((a, b) => b.bookings - a.bookings || (b.visits || 0) - (a.visits || 0));
                })()} />
              </Card>
              {d.programs.length > 0 && (
                <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                  <CardTitle title={t('programs_t')} />
                  <Table cols={[t('c_service'), t('c_sessions'), t('c_avg')]} widths={['minmax(0, 1.6fr)', '70px', '80px']} rowHeight={44}
                    rows={d.programs} rowKey={(p) => p.title} render={(p) => [<b>{p.title}</b>, String(p.sessions), String(p.avg)]} />
                </Card>
              )}
              <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                <CardTitle title={t('lost_t')} />
                {d.lost.length ? (
                  <Table cols={[t('c_client'), t('c_last_l')]} widths={['minmax(0, 1.6fr)', '90px']} rowHeight={44}
                    rows={d.lost} rowKey={(p) => p.telegram_id}
                    render={(p) => [<><Avatar name={p.name} size={28} /><b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b></>, shortDate(p.last, lang)]} />
                ) : <Empty text={t('no_data')} />}
              </Card>
            </div>
          </div>
        )}
      </Body>
    </>
  );
};

export const StatsSection: React.FC<{ team: boolean; classFirst: boolean }> = ({ team, classFirst }) =>
  (classFirst ? <ClassStats /> : <BookingStats team={team} />);

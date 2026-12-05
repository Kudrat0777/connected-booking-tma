// Раздел «Клиенты»: таблица с фильтрами и карточка справа. Для инструкторов групп — ученики.
import React, { useEffect, useMemo, useState } from 'react';

import { CurrentMaster, Customer, CustomerDetail, CustomerSort, fetchCustomer, fetchCustomers, saveCustomerNote } from '../helpers/api';
import { ClassStudent, ClassStudentCard, fetchClassStudent, fetchClassStudents, saveClassStudentNote } from '../helpers/classes';
import { C, btn } from './ui';
import { PassMeter } from './Passes';
import {
  Avatar, Badge, Body, Card, Chip, CloseX, Empty, MiniStat, NameCell, SearchInput, SidePanel, Table, TopBar,
  dateTime, downloadCsv, money, selectStyle, shortDate, useT,
} from './kit';

const PAGE = 50;
const DAY = 864e5;
type Filter = 'all' | 'regular' | 'lost' | 'new' | 'active';

const daysAgo = (iso: string | null | undefined) => (iso ? (Date.now() - new Date(iso).getTime()) / DAY : Infinity);

function tagOf(c: Customer): Filter | '' {
  if (daysAgo(c.first_visit) <= 30) return 'new';
  if (c.visits > 0 && !c.upcoming && daysAgo(c.last_visit) > 60) return 'lost';
  if (c.visits >= 3) return 'regular';
  return '';
}

const tgHref = (username?: string, id?: number | null) => (username ? `https://t.me/${username}` : id ? `tg://user?id=${id}` : '');

const Pager: React.FC<{ page: number; total: number; onPage: (p: number) => void }> = ({ page, total, onPage }) => {
  const { t } = useT();
  const pages = Math.max(1, Math.ceil(total / PAGE));
  if (!total) return null;
  return (
    <div style={{ padding: '12px 16px', fontSize: 13, color: C.hint, display: 'flex', alignItems: 'center', gap: 8 }}>
      <span>{t('shown', { a: page * PAGE + 1, b: Math.min(total, (page + 1) * PAGE), n: total })}</span>
      {pages > 1 && (
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
          <button type="button" disabled={page === 0} style={btn('line', 30)} onClick={() => onPage(page - 1)}>‹</button>
          <span style={{ alignSelf: 'center', padding: '0 6px' }}>{page + 1} / {pages}</span>
          <button type="button" disabled={page >= pages - 1} style={btn('line', 30)} onClick={() => onPage(page + 1)}>›</button>
        </span>
      )}
    </div>
  );
};

const NoteBox: React.FC<{ initial: string; onSave: (text: string) => Promise<unknown> }> = ({ initial, onSave }) => {
  const { t } = useT();
  const [note, setNote] = useState(initial);
  const [saved, setSaved] = useState(true);
  useEffect(() => { setNote(initial); setSaved(true); }, [initial]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 13, fontWeight: 700 }}>{t('note')} <span style={{ color: C.hint, fontWeight: 500 }}>· {t('note_shared')}</span></span>
      <textarea value={note} rows={3} placeholder={t('note_ph')} onChange={(e) => { setNote(e.target.value); setSaved(false); }}
        style={{ padding: '10px 12px', borderRadius: 12, border: `1px solid ${C.line}`, fontFamily: 'inherit', fontSize: 14, resize: 'vertical', lineHeight: 1.45 }} />
      {!saved && <button type="button" style={{ ...btn('line', 34), alignSelf: 'flex-start' }}
        onClick={() => onSave(note).then(() => setSaved(true)).catch(() => alert(t('err')))}>{t('save')}</button>}
    </div>
  );
};

// ---------------- Клиенты по записям ----------------

const CustomerCard: React.FC<{ id: string; canNote: boolean; onClose: () => void; onBook: (c: Customer) => void; onNote: (key: string, note: string) => void }> = ({ id, canNote, onClose, onBook, onNote }) => {
  const { t, lang } = useT();
  const [c, setC] = useState<CustomerDetail | null>(null);
  useEffect(() => { setC(null); fetchCustomer(id).then(setC).catch(() => setC(null)); }, [id]);
  if (!c) return <SidePanel><Empty text={t('loading')} /></SidePanel>;

  const now = Date.now();
  const href = tgHref(c.username, c.telegram_id);
  const status = (h: CustomerDetail['history'][number]) => {
    if (h.status === 'rejected') return <Badge kind="red">{t('h_rejected')}</Badge>;
    if (h.status === 'pending') return <Badge kind="orange">{t('h_pending')}</Badge>;
    return new Date(h.time).getTime() < now ? <Badge kind="green">{t('h_done')}</Badge> : <Badge kind="blue">{t('h_booked')}</Badge>;
  };
  return (
    <SidePanel>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Avatar name={c.name} size={52} />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <b style={{ fontSize: 18 }}>{c.name}</b>
            <span style={{ fontSize: 13, color: C.hint }}>
              {[c.phone, c.username ? `@${c.username}` : '', c.first_visit ? t('since', { date: shortDate(c.first_visit, lang, true) }) : ''].filter(Boolean).join(' · ')}
            </span>
          </span>
          <CloseX onClick={onClose} label={t('close')} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {href && <a href={href} target="_blank" rel="noreferrer" style={{ ...btn('line', 38), flex: 1, textDecoration: 'none', background: '#2AABEE', color: '#fff', border: 'none' }}>{t('write')}</a>}
          {c.phone && <a href={`tel:${c.phone}`} style={{ ...btn('line', 38), flex: 1, textDecoration: 'none' }}>📞 {t('call')}</a>}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          <MiniStat label={t('c_visits')} value={String(c.visits)} />
          <MiniStat label={t('spent')} value={money(c.spent)} />
          <MiniStat label={t('cancels_n')} value={String(c.cancelled)} />
        </div>
        {c.next_visit && (
          <div style={{ padding: 12, borderRadius: 12, background: C.soft, fontSize: 13, lineHeight: 1.45 }}>
            📅 <b>{t('next_visit')}</b><br />{dateTime(c.next_visit, lang)}
          </div>
        )}
        {canNote && <NoteBox initial={c.note || ''} onSave={(text) => saveCustomerNote(c.key, text).then(() => onNote(c.key, text))} />}
        {c.history.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 13, fontWeight: 700, paddingBottom: 4 }}>{t('history')}</span>
            {c.history.slice(0, 20).map((h) => (
              <div key={h.id} style={{ display: 'flex', gap: 10, padding: '9px 0', borderBottom: '1px solid #F0F1F3', fontSize: 13, alignItems: 'center' }}>
                <span style={{ width: 96, color: C.hint, flex: '0 0 auto' }}>{shortDate(h.time, lang, true)}</span>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <b>{h.service}</b>
                  <span style={{ color: C.hint }}>{[h.master, h.price ? `${money(h.price)} ${t('sum')}` : ''].filter(Boolean).join(' · ')}</span>
                </span>
                {status(h)}
              </div>
            ))}
          </div>
        )}
        {c.last_service_id && (
          <button type="button" style={{ ...btn('green', 44), width: '100%' }} onClick={() => onBook(c)}>
            {t('rebook')}{c.last_service ? `: ${c.last_service}` : ''}
          </button>
        )}
      </div>
    </SidePanel>
  );
};

const BookingClients: React.FC<{ me: CurrentMaster; team: boolean; onBook: (c: Customer) => void }> = ({ me, team, onBook }) => {
  const { t, lang } = useT();
  const [all, setAll] = useState<Customer[] | null>(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<CustomerSort>('recent');
  const [filter, setFilter] = useState<Filter>('all');
  const [master, setMaster] = useState('');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchCustomers({ q, sort, scope: team ? 'team' : '' }).then(setAll).catch(() => setAll([]));
    }, q ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [q, sort, team]);
  useEffect(() => setPage(0), [q, sort, filter, master]);

  const masters = useMemo(() => [...new Set((all || []).map((c) => c.last_master).filter(Boolean))].sort(), [all]);
  const byMaster = (all || []).filter((c) => !master || c.last_master === master);
  const counts = { all: byMaster.length, regular: 0, lost: 0, new: 0, active: 0 } as Record<Filter, number>;
  byMaster.forEach((c) => { const tag = tagOf(c); if (tag) counts[tag] += 1; });
  const list = filter === 'all' ? byMaster : byMaster.filter((c) => tagOf(c) === filter);
  const shown = list.slice(page * PAGE, (page + 1) * PAGE);
  const wide = !open;

  const exportCsv = () => downloadCsv('ctime-clients.csv', [
    [t('c_client'), 'Телефон', 'Telegram', t('c_visits'), t('c_spent'), t('c_last'), t('c_next'), t('c_master'), t('note')],
    ...list.map((c) => [c.name, c.phone, c.username ? `@${c.username}` : '', c.visits, c.spent, c.last_visit?.slice(0, 10), c.next_visit?.slice(0, 16).replace('T', ' '), c.last_master, c.note]),
  ]);
  const TAGS: Record<string, [string, 'green' | 'orange' | 'blue']> = { regular: [t('tag_regular'), 'green'], lost: [t('tag_lost'), 'orange'], new: [t('tag_new'), 'blue'] };

  return (
    <>
      <TopBar title={t('clients')} sub={all ? t('cl_people', { n: all.length }) : ''}>
        <SearchInput value={q} onChange={setQ} placeholder={t('cl_search')} />
        <button type="button" style={btn('line', 36)} onClick={exportCsv} disabled={!list.length}>{t('csv')}</button>
      </TopBar>
      <Body>
        <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', borderBottom: `1px solid ${C.line}` }}>
            {(['all', 'regular', 'lost', 'new'] as Filter[]).map((f) => (
              <Chip key={f} on={filter === f} count={counts[f]} onClick={() => setFilter(f)}>{t(`f_${f}` as any)}</Chip>
            ))}
            <span style={{ marginLeft: 'auto' }} />
            {team && masters.length > 1 && (
              <select value={master} onChange={(e) => setMaster(e.target.value)} style={selectStyle} aria-label={t('c_master')}>
                <option value="">{t('all_masters')}</option>
                {masters.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            )}
            <select value={sort} onChange={(e) => setSort(e.target.value as CustomerSort)} style={selectStyle} aria-label={t('sort')}>
              <option value="recent">{t('s_recent')}</option>
              <option value="visits">{t('s_visits')}</option>
              <option value="spent">{t('s_spent')}</option>
            </select>
          </div>
          {all === null ? <Empty text={t('loading')} /> : !shown.length ? <Empty text={all.length ? t('not_found') : t('empty_clients')} /> : (
            <Table cols={[t('c_client'), t('c_visits'), ...(wide ? [t('c_spent'), t('c_last')] : []), t('c_next'), ...(wide && team ? [t('c_master')] : []), ...(wide ? [''] : [])]}
              widths={['minmax(180px, 2.3fr)', '64px', ...(wide ? ['120px', '80px'] : []), '150px', ...(wide && team ? ['minmax(0, 1fr)'] : []), ...(wide ? ['120px'] : [])]}
              rows={shown} rowKey={(c) => c.key} selected={open} onRow={(c) => setOpen(c.key)}
              render={(c) => {
                const tag = tagOf(c);
                return [
                  <><Avatar name={c.name} /><NameCell name={c.name} sub={c.phone || (c.username ? `@${c.username}` : '')} /></>,
                  <b>{c.visits}</b>,
                  ...(wide ? [`${money(c.spent)} ${t('sum')}`, shortDate(c.last_visit, lang)] : []),
                  c.next_visit ? <b style={{ color: C.ink2 }}>{dateTime(c.next_visit, lang)}</b> : <span style={{ color: C.hint }}>—</span>,
                  ...(wide && team ? [<span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.last_master}</span>] : []),
                  ...(wide ? [tag && TAGS[tag] ? <Badge kind={TAGS[tag][1]}>{TAGS[tag][0]}</Badge> : ''] : []),
                ];
              }} />
          )}
          <Pager page={page} total={list.length} onPage={setPage} />
        </Card>
        {open && <CustomerCard id={open} canNote={!!me.business} onClose={() => setOpen(null)} onBook={onBook}
          onNote={(key, note) => setAll((l) => (l || []).map((c) => (c.key === key ? { ...c, note } : c)))} />}
      </Body>
    </>
  );
};

// ---------------- Ученики групп ----------------

const StudentCard: React.FC<{ id: number; canNote: boolean; onClose: () => void }> = ({ id, canNote, onClose }) => {
  const { t, lang } = useT();
  const [s, setS] = useState<ClassStudentCard | null>(null);
  useEffect(() => { setS(null); fetchClassStudent(id).then(setS).catch(() => setS(null)); }, [id]);
  if (!s) return <SidePanel><Empty text={t('loading')} /></SidePanel>;
  const href = tgHref(s.username, s.telegram_id);
  const ST: Record<string, [string, 'green' | 'red' | 'blue' | 'orange']> = {
    done: [t('h_done'), 'green'], canceled: [t('h_canceled'), 'red'], booked: [t('h_booked'), 'blue'], waiting: [t('h_waiting'), 'orange'],
    missed: [t('h_missed'), 'red'],
  };
  return (
    <SidePanel>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Avatar name={s.name} size={52} />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <b style={{ fontSize: 18 }}>{s.name}</b>
            <span style={{ fontSize: 13, color: C.hint }}>
              {[s.phone, s.username ? `@${s.username}` : '', s.since ? t('since', { date: shortDate(s.since, lang, true) }) : ''].filter(Boolean).join(' · ')}
            </span>
          </span>
          <CloseX onClick={onClose} label={t('close')} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {href && <a href={href} target="_blank" rel="noreferrer" style={{ ...btn('line', 38), flex: 1, textDecoration: 'none', background: '#2AABEE', color: '#fff', border: 'none' }}>{t('write')}</a>}
          {s.phone && <a href={`tel:${s.phone}`} style={{ ...btn('line', 38), flex: 1, textDecoration: 'none' }}>📞 {t('call')}</a>}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          <MiniStat label={t('c_visits')} value={String(s.total)} />
          <MiniStat label={t('this_month')} value={`${s.this_month} / ${s.prev_month}`} />
          <MiniStat label={t('cancels_n')} value={String(s.canceled)} />
        </div>
        {s.next && (
          <div style={{ padding: 12, borderRadius: 12, background: C.soft, fontSize: 13, lineHeight: 1.45 }}>
            📅 <b>{t('next_visit')}</b><br />{dateTime(s.next.start, lang)} · {s.next.group}{s.next.program ? ` · ${s.next.program}` : ''}
          </div>
        )}
        {s.groups.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {s.groups.map((g) => <Badge key={g.name}>{g.name} · {g.start} · {g.count}</Badge>)}
          </div>
        )}
        {(s.passes || []).filter((p) => p.left == null || p.left > 0).slice(0, 2).map((p) => (
          <div key={p.id} style={{ padding: 12, borderRadius: 12, background: C.soft, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ display: 'flex', justifyContent: 'space-between' }}><b>🎟 {p.name}</b>
              <span style={{ color: C.hint }}>{t('ps_until', { d: shortDate(p.ends_on, lang) })}</span></span>
            {p.classes != null && <><b style={{ fontSize: 18 }}>{t('ps_left_of', { a: p.left ?? 0, b: p.classes })}</b><PassMeter left={p.left ?? 0} total={p.classes} /></>}
            {!p.paid && <span style={{ color: C.red, fontWeight: 700 }}>{t('ps_unpaid')}</span>}
          </div>
        ))}
        {canNote && <NoteBox initial={s.note || ''} onSave={(text) => saveClassStudentNote(s.telegram_id, text)} />}
        {s.history.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 13, fontWeight: 700, paddingBottom: 4 }}>{t('history')}</span>
            {s.history.slice(0, 20).map((h, i) => (
              <div key={`${h.date}-${i}`} style={{ display: 'flex', gap: 10, padding: '9px 0', borderBottom: '1px solid #F0F1F3', fontSize: 13, alignItems: 'center' }}>
                <span style={{ width: 96, color: C.hint, flex: '0 0 auto' }}>{shortDate(h.date, lang, true)}</span>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <b>{h.group}</b>{h.program && <span style={{ color: C.hint }}>{h.program}</span>}
                </span>
                {ST[h.status] && <Badge kind={ST[h.status][1]}>{ST[h.status][0]}</Badge>}
              </div>
            ))}
          </div>
        )}
      </div>
    </SidePanel>
  );
};

const isActive = (s: ClassStudent) => !!s.next || daysAgo(s.last) <= 14;

const Students: React.FC<{ me: CurrentMaster }> = ({ me }) => {
  const { t, lang } = useT();
  const [all, setAll] = useState<ClassStudent[] | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => fetchClassStudents(q, 'all').then(setAll).catch(() => setAll([])), q ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [q]);
  useEffect(() => setPage(0), [q, filter]);

  const pick = (f: Filter) => (all || []).filter((s) => f === 'all' || (f === 'active' ? isActive(s) : s.tag === f));
  const list = pick(filter);
  const shown = list.slice(page * PAGE, (page + 1) * PAGE);
  const wide = !open;
  const exportCsv = () => downloadCsv('ctime-students.csv', [
    [t('c_client'), 'Телефон', 'Telegram', t('c_visits'), t('c_groups'), t('c_last'), t('c_next'), t('note')],
    ...list.map((s) => [s.name, s.phone, s.username ? `@${s.username}` : '', s.total, s.groups.join(', '), s.last, s.next?.start.slice(0, 16).replace('T', ' '), s.note]),
  ]);

  return (
    <>
      <TopBar title={t('students')} sub={all ? t('cl_people', { n: all.length }) : ''}>
        <SearchInput value={q} onChange={setQ} placeholder={t('cl_search')} />
        <button type="button" style={btn('line', 36)} onClick={exportCsv} disabled={!list.length}>{t('csv')}</button>
      </TopBar>
      <Body>
        <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', display: 'flex', gap: 8, flexWrap: 'wrap', borderBottom: `1px solid ${C.line}` }}>
            {(['all', 'active', 'new', 'lost'] as Filter[]).map((f) => (
              <Chip key={f} on={filter === f} count={pick(f).length} onClick={() => setFilter(f)}>{t(f === 'new' ? 'tag_new' : `f_${f}` as any)}</Chip>
            ))}
          </div>
          {all === null ? <Empty text={t('loading')} /> : !shown.length ? <Empty text={all.length ? t('not_found') : t('empty_clients')} /> : (
            <Table cols={[t('c_client'), t('c_visits'), ...(wide ? [t('c_groups'), t('c_last')] : []), t('c_next'), ...(wide ? [''] : [])]}
              widths={['minmax(180px, 2fr)', '64px', ...(wide ? ['minmax(0, 1.2fr)', '80px'] : []), '170px', ...(wide ? ['120px'] : [])]}
              rows={shown} rowKey={(s) => s.telegram_id} selected={open} onRow={(s) => setOpen(s.telegram_id)}
              render={(s) => [
                <><Avatar name={s.name} /><NameCell name={s.name} sub={s.phone || (s.username ? `@${s.username}` : '')} /></>,
                <b>{s.total}</b>,
                ...(wide ? [<span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: C.hint }}>{s.groups.join(', ')}</span>, shortDate(s.last, lang)] : []),
                s.next ? <b style={{ color: C.ink2 }}>{dateTime(s.next.start, lang)}</b> : <span style={{ color: C.hint }}>—</span>,
                ...(wide ? [s.tag === 'new' ? <Badge kind="blue">{t('tag_new')}</Badge> : s.tag === 'lost' ? <Badge kind="orange">{t('tag_lost')}</Badge> : ''] : []),
              ]} />
          )}
          <Pager page={page} total={list.length} onPage={setPage} />
        </Card>
        {open && <StudentCard id={open} canNote={!!me.business} onClose={() => setOpen(null)} />}
      </Body>
    </>
  );
};

export const ClientsSection: React.FC<{ me: CurrentMaster; team: boolean; classFirst: boolean; onBook: (c: Customer) => void }> = ({ me, team, classFirst, onBook }) =>
  (classFirst ? <Students me={me} /> : <BookingClients me={me} team={team} onBook={onBook} />);

// Раздел «Абонементы»: тарифы, абонементы учеников, выдача, детали со списаниями, правило неявки.
import React, { useCallback, useEffect, useState } from 'react';

import {
  ClassGroup, ClassPassRow, ClassStudent, OnlinePayment, PassList, PassSettings, PassTariff, deleteTariff, fetchClassManage,
  fetchClassStudents, fetchOnlinePayments, fetchPass, fetchPassSettings, fetchPasses, fetchTariffs, issuePass, passAction,
  refundPayment, savePassSettings, saveTariff,
} from '../helpers/classes';
import { C, addDays, btn, isoDay } from './ui';
import {
  Avatar, Badge, Body, Card, Chip, CloseX, Empty, Seg, SearchInput, SidePanel, Table, Toggle, TopBar, downloadCsv, field, fieldLabel,
  money, shortDate, useT,
} from './kit';

type Filter = 'active' | 'ending' | 'unpaid' | 'done';
type Panel = { kind: 'issue'; student?: { telegram_id: number; name: string } } | { kind: 'tariff'; tariff?: PassTariff } | { kind: 'pass'; id: number } | null;

export const PassMeter: React.FC<{ left: number; total: number }> = ({ left, total }) => (
  <span style={{ display: 'block', width: '100%', height: 6, borderRadius: 3, background: C.page }}>
    <span style={{ display: 'block', width: `${total ? (100 * left) / total : 0}%`, height: 6, borderRadius: 3, background: left <= 1 ? C.red : left <= 2 ? '#FF9500' : C.green }} />
  </span>
);

// ---------------- Тариф ----------------

const TariffForm: React.FC<{ tariff?: PassTariff; groups: ClassGroup[]; onClose: () => void; onSaved: () => void }> = ({ tariff, groups, onClose, onSaved }) => {
  const { t } = useT();
  const [name, setName] = useState(tariff?.name || '');
  const [classes, setClasses] = useState<number | null>(tariff ? tariff.classes : 8);
  const [days, setDays] = useState(tariff?.days || 35);
  const [price, setPrice] = useState(tariff?.price != null ? String(tariff.price) : '');
  const [ids, setIds] = useState<number[]>(tariff?.group_ids || []);
  const [online, setOnline] = useState(tariff?.sell_online ?? true);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await saveTariff({ name: name.trim() || (classes ? t('ps_classes_n', { n: classes }) : t('ps_unlimited')), classes, days, price: price ? Number(price) : null, group_ids: ids, sell_online: online }, tariff?.id);
      onSaved();
    } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!tariff || !window.confirm(t('ps_t_delete_q', { name: tariff.name }))) return;
    try { await deleteTariff(tariff.id); onSaved(); } catch (e: any) { alert(e?.message || t('err')); }
  };
  return (
    <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center' }}><b style={{ fontSize: 18 }}>{tariff ? tariff.name : t('ps_t_title')}</b><CloseX onClick={onClose} label={t('close')} /></div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_t_name')}</span>
        <input autoFocus value={name} placeholder={classes ? t('ps_classes_n', { n: classes }) : t('ps_unlimited')} onChange={(e) => setName(e.target.value)} style={field} /></label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
        <Toggle on={classes == null} label={t('ps_t_unlimited')} onChange={(v) => setClasses(v ? null : 8)} /><b>{t('ps_t_unlimited')}</b>
      </div>
      <div style={{ display: 'flex', gap: 12 }}>
        {classes != null && (
          <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_t_classes')}</span>
            <input type="number" min={1} max={500} value={classes} onChange={(e) => setClasses(Math.max(1, Number(e.target.value) || 1))} style={field} /></label>
        )}
        <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_t_days')}</span>
          <input type="number" min={1} max={400} value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))} style={field} /></label>
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_t_price')}</span>
        <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} style={field} /></label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
        <Toggle on={online} label={t('op_sell')} onChange={setOnline} /><span><b>{t('op_sell')}</b><br /><span style={{ fontSize: 12, color: C.hint }}>{t('op_sell_hint')}</span></span>
      </div>
      {groups.length > 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_t_groups')}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Chip on={!ids.length} onClick={() => setIds([])}>{t('ps_all_groups')}</Chip>
            {groups.map((g) => <Chip key={g.id} on={ids.includes(g.id)} onClick={() => setIds(ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id])}>{g.name}</Chip>)}
          </div></div>
      )}
      <div style={{ display: 'flex', gap: 8 }}>
        {tariff && <button type="button" style={btn('red', 40)} onClick={remove}>{t('ps_t_delete')}</button>}
        <span style={{ flex: 1 }} />
        <button type="button" style={btn('line', 40)} onClick={onClose}>{t('sv_cancel')}</button>
        <button type="button" style={btn('green', 40)} disabled={busy} onClick={save}>{busy ? '…' : t('save')}</button>
      </div>
    </div>
  );
};

// ---------------- Выдача ----------------

export const IssueForm: React.FC<{ tariffs: PassTariff[]; student?: { telegram_id: number; name: string }; onClose: () => void; onDone: () => void }> = ({ tariffs, student, onClose, onDone }) => {
  const { t, lang } = useT();
  const [who, setWho] = useState(student || null);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<ClassStudent[]>([]);
  const [tariffId, setTariffId] = useState<number | null>(tariffs[0]?.id ?? null);
  const [start, setStart] = useState(isoDay(new Date()));
  const [method, setMethod] = useState<'cash' | 'transfer' | ''>('cash');
  const [sum, setSum] = useState(tariffs[0]?.price != null ? String(tariffs[0].price) : '');
  const [current, setCurrent] = useState<ClassPassRow | null>(null);
  const [busy, setBusy] = useState(false);
  const tariff = tariffs.find((x) => x.id === tariffId);

  useEffect(() => {
    if (who || q.trim().length < 1) { setFound([]); return undefined; }
    const id = window.setTimeout(() => fetchClassStudents(q, 'all').then((l) => setFound(l.slice(0, 6))).catch(() => setFound([])), 250);
    return () => window.clearTimeout(id);
  }, [q, who]);
  useEffect(() => {
    setCurrent(null);
    if (!who) return;
    fetchPasses('active', who.name).then((l) => setCurrent(l.items.find((p) => p.telegram_id === who.telegram_id && (p.left == null || p.left > 0)) || null)).catch(() => undefined);
  }, [who]);

  const save = async () => {
    if (!who || !tariff) return;
    setBusy(true);
    try {
      await issuePass({ telegram_id: who.telegram_id, tariff_id: tariff.id, pay_method: method, price: sum ? Number(sum) : null, starts_on: start });
      onDone();
    } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };

  return (
    <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center' }}><b style={{ fontSize: 18 }}>{t('ps_i_title')}</b><CloseX onClick={onClose} label={t('close')} /></div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_i_student')}</span>
        {who ? (
          <div style={{ ...field, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderColor: C.green }}>
            <b>{who.name || '—'}</b>
            {!student && <button type="button" onClick={() => { setWho(null); setQ(''); }} style={{ border: 'none', background: 'none', color: C.hint, cursor: 'pointer', fontSize: 18 }}>×</button>}
          </div>
        ) : <input autoFocus value={q} placeholder={t('ps_i_student_ph')} onChange={(e) => setQ(e.target.value)} style={field} />}
        {!who && found.length > 0 && (
          <div style={{ borderRadius: 12, border: `1px solid ${C.line}`, overflow: 'hidden' }}>
            {found.map((s) => (
              <button key={s.telegram_id} type="button" onClick={() => setWho({ telegram_id: s.telegram_id, name: s.name })} style={{ width: '100%', padding: '9px 12px', border: 'none', borderBottom: `1px solid ${C.line}`, background: C.bg, display: 'flex', justifyContent: 'space-between', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14 }}>
                <b>{s.name}</b><span style={{ color: C.hint }}>{s.username ? `@${s.username}` : s.phone}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_i_tariff')}</span>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {tariffs.map((x) => (
            <button key={x.id} type="button" onClick={() => { setTariffId(x.id); setSum(x.price != null ? String(x.price) : ''); }} style={{
              padding: '10px 12px', borderRadius: 12, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, display: 'flex', flexDirection: 'column',
              border: tariffId === x.id ? `2px solid ${C.green}` : `1px solid ${C.line}`, background: tariffId === x.id ? C.soft : '#fff', color: C.ink,
            }}><b>{x.name}</b><span style={{ color: C.hint }}>{x.price != null ? `${money(x.price)} ${t('sum')}` : '—'}</span></button>
          ))}
        </div></div>
      <div style={{ display: 'flex', gap: 12 }}>
        <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_i_start')}</span>
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} style={field} /></label>
        <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_i_until')}</span>
          <span style={{ ...field, display: 'flex', alignItems: 'center', background: C.bg }}>{tariff ? shortDate(addDays(start, tariff.days - 1), lang, true) : '—'}</span></label>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_i_pay')}</span>
        <Seg items={[{ key: 'cash', label: t('ps_cash') }, { key: 'transfer', label: t('ps_transfer') }, { key: '', label: t('ps_i_later') }]} value={method} onChange={setMethod} /></div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('ps_i_sum')}</span>
        <input inputMode="numeric" value={sum} onChange={(e) => setSum(e.target.value.replace(/\D/g, ''))} style={field} />
        <span style={{ fontSize: 12, color: C.hint }}>{t('ps_i_sum_hint')}</span></label>
      {current && who && (
        <div style={{ padding: '10px 12px', borderRadius: 10, background: C.page, fontSize: 12, lineHeight: 1.45, color: C.hint }}>
          {t('ps_i_current', { name: who.name.split(' ')[0], pass: current.name, left: current.left == null ? '∞' : String(current.left) })}
        </div>
      )}
      <button type="button" style={{ ...btn('green', 44), opacity: who && tariff ? 1 : 0.5 }} disabled={!who || !tariff || busy} onClick={save}>{busy ? '…' : t('ps_i_go')}</button>
    </div>
  );
};

// ---------------- Детали абонемента ----------------

const PassDetail: React.FC<{ id: number; onClose: () => void; onChanged: () => void }> = ({ id, onClose, onChanged }) => {
  const { t, lang } = useT();
  const [p, setP] = useState<ClassPassRow | null>(null);
  useEffect(() => { setP(null); fetchPass(id).then(setP).catch(() => setP(null)); }, [id]);
  const act = async (action: 'pay' | 'cancel' | 'undo', body: Record<string, unknown> = {}) => {
    if (action === 'cancel' && !window.confirm(t('ps_cancel_q'))) return;
    try { setP(await passAction(id, action, body)); onChanged(); if (action === 'cancel') onClose(); } catch (e: any) { alert(e?.message || t('err')); }
  };
  if (!p) return <Empty text={t('loading')} />;
  return (
    <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Avatar name={p.client_name || '?'} size={44} />
        <span style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontSize: 17 }}>{p.client_name || '—'}</b>
          <span style={{ fontSize: 13, color: C.hint }}>{p.name} · {t('ps_bought', { d: shortDate(p.created_at, lang, true) })}</span></span>
        <CloseX onClick={onClose} label={t('close')} />
      </div>
      <div style={{ padding: 16, borderRadius: 16, background: C.soft, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <b style={{ fontSize: 30 }}>{p.classes == null ? '∞' : t('ps_left_of', { a: p.left ?? 0, b: p.classes })}</b>
        {p.classes != null && <PassMeter left={p.left ?? 0} total={p.classes} />}
        <span style={{ fontSize: 13, color: C.hint }}>{shortDate(p.starts_on, lang)} – {shortDate(p.ends_on, lang, true)}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
        <span style={{ flex: 1 }}>{p.price != null ? `${money(p.price)} ${t('sum')}` : '—'} · {p.paid ? t(p.pay_method === 'transfer' ? 'ps_transfer' : p.pay_method === 'online' ? 'op_online' : 'ps_cash') : <b style={{ color: C.red }}>{t('ps_unpaid')}</b>}</span>
        {!p.paid && <><button type="button" style={btn('green', 34)} onClick={() => act('pay', { method: 'cash' })}>{t('ps_cash')}</button>
          <button type="button" style={btn('line', 34)} onClick={() => act('pay', { method: 'transfer' })}>{t('ps_transfer')}</button></>}
      </div>
      <b style={{ fontSize: 14 }}>{t('ps_d_history')}</b>
      {(p.uses || []).length === 0 ? <span style={{ fontSize: 13, color: C.hint }}>—</span> : (p.uses || []).map((u) => (
        <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, padding: '6px 0', borderBottom: '1px solid #F0F1F3', opacity: u.refunded ? 0.5 : 1 }}>
          <span style={{ width: 70, color: C.hint }}>{shortDate(u.date, lang)}</span>
          <span style={{ flex: 1 }}>{u.group} · {t(`ps_r_${u.reason}` as any)}</span>
          {u.refunded ? <Badge>{t('ps_refunded')}</Badge> : u.can_undo
            ? <button type="button" onClick={() => act('undo', { use_id: u.id })} style={{ border: 'none', background: 'none', color: C.red, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{t('ps_undo')}</button> : <b>−1</b>}
        </div>
      ))}
      {p.can_cancel && !p.canceled && <button type="button" style={{ ...btn('red', 38), alignSelf: 'flex-start' }} onClick={() => act('cancel')}>{t('ps_cancel')}</button>}
    </div>
  );
};

// ---------------- Раздел ----------------

export const PassesSection: React.FC = () => {
  const { t, lang } = useT();
  const [tariffs, setTariffs] = useState<PassTariff[]>([]);
  const [groups, setGroups] = useState<ClassGroup[]>([]);
  const [filter, setFilter] = useState<Filter>('active');
  const [q, setQ] = useState('');
  const [list, setList] = useState<PassList | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [settings, setSettings] = useState<PassSettings | null>(null);
  const [tab, setTab] = useState<'passes' | 'online'>('passes');
  const [online, setOnline] = useState<{ items: OnlinePayment[]; sum_30d: number; count_30d: number } | null>(null);

  const loadTariffs = useCallback(() => { fetchTariffs().then(setTariffs).catch(() => setTariffs([])); }, []);
  const load = useCallback(() => { fetchPasses(filter, q).then(setList).catch(() => setList({ items: [], counts: { active: 0, ending: 0, unpaid: 0, done: 0 }, sold_30d: 0, sold_30d_count: 0 })); }, [filter, q]);
  useEffect(() => {
    loadTariffs();
    fetchClassManage().then((d) => setGroups(d.groups)).catch(() => undefined);
    fetchPassSettings().then(setSettings).catch(() => undefined);
  }, [loadTariffs]);
  useEffect(() => { const id = window.setTimeout(load, q ? 250 : 0); return () => window.clearTimeout(id); }, [load, q]);

  const groupNames = (ids: number[]) => (ids.length ? groups.filter((g) => ids.includes(g.id)).map((g) => g.name).join(', ') : t('ps_all_groups'));
  const status = (p: ClassPassRow) => {
    if (p.status === 'done') return <Badge kind="red">{t('ps_st_done')}</Badge>;
    if (!p.paid) return <Badge kind="red">{t('ps_st_unpaid')}</Badge>;
    if (p.left === 1) return <Badge kind="orange">{t('ps_st_last')}</Badge>;
    if (p.ending) return <Badge kind="orange">{t('ps_st_soon')}</Badge>;
    return <Badge kind="green">{t('ps_st_active')}</Badge>;
  };
  const term = (p: ClassPassRow) => (p.status === 'done' ? t('ps_ended', { d: shortDate(p.ends_on, lang) }) : t('ps_until', { d: shortDate(p.ends_on, lang) }));
  const csv = () => list && downloadCsv(`ctime-passes-${filter}.csv`, [
    [t('ps_c_student'), t('ps_c_pass'), t('ps_t_classes'), t('ps_c_left'), t('ps_i_start'), t('ps_i_until'), t('ps_t_price'), t('ps_c_pay')],
    ...list.items.map((p) => [p.client_name, p.name, p.classes ?? '∞', p.left ?? '∞', p.starts_on, p.ends_on, p.price, p.paid ? t(p.pay_method === 'transfer' ? 'ps_transfer' : p.pay_method === 'online' ? 'op_online' : 'ps_cash') : t('ps_unpaid')]),
  ]);
  const refresh = () => { load(); };
  const loadOnline = useCallback(() => { fetchOnlinePayments().then(setOnline).catch(() => setOnline({ items: [], sum_30d: 0, count_30d: 0 })); }, []);
  useEffect(() => { if (tab === 'online') loadOnline(); }, [tab, loadOnline]);
  const setOpt = (o: Partial<Pick<PassSettings, 'charge_no_show' | 'online_pay'>>) => {
    if (settings) setSettings({ ...settings, ...o });
    savePassSettings(o).then(setSettings).catch(() => alert(t('err')));
  };
  const refund = async (p: OnlinePayment) => {
    if (!window.confirm(t('op_refund_q', { name: p.client_name || '—', sum: money(p.amount) }))) return;
    try { await refundPayment(p.id); loadOnline(); load(); } catch (e: any) { alert(e?.message || t('err')); }
  };

  return (
    <>
      <TopBar title={t('passes')} sub={tab === 'online' ? (online ? t('op_sub', { n: online.count_30d, s: money(online.sum_30d) }) : '') : list ? t('ps_sub', { a: list.counts.active, s: money(list.sold_30d) }) : ''}>
        {settings?.online_pay && <Seg items={[{ key: 'passes', label: t('passes') }, { key: 'online', label: t('op_tab') }]} value={tab} onChange={setTab} />}
        <button type="button" style={btn('line', 36)} disabled={!list?.items.length} onClick={csv}>{t('csv')}</button>
        <button type="button" style={btn('green', 38)} onClick={() => setPanel(tariffs.length ? { kind: 'issue' } : { kind: 'tariff' })}>{t('ps_issue')}</button>
      </TopBar>
      <Body>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {tariffs.map((x) => (
              <button key={x.id} type="button" onClick={() => setPanel({ kind: 'tariff', tariff: x })} style={{
                flex: '1 1 180px', minWidth: 0, padding: 16, borderRadius: 16, border: `1px solid ${panel?.kind === 'tariff' && panel.tariff?.id === x.id ? C.green : C.line}`,
                background: '#fff', display: 'flex', flexDirection: 'column', gap: 4, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: C.ink,
              }}>
                <b style={{ fontSize: 16 }}>{x.name}</b>
                <span style={{ fontSize: 13, color: C.hint }}>{x.classes ? t('ps_classes_n', { n: x.classes }) : t('ps_unlimited')} · {t('ps_days', { n: x.days })}</span>
                <b style={{ fontSize: 22, marginTop: 4 }}>{x.price != null ? money(x.price) : '—'} <span style={{ fontSize: 13, color: C.hint, fontWeight: 500 }}>{t('sum')}</span></b>
                <span style={{ fontSize: 12, color: C.hint }}>{groupNames(x.group_ids)}{x.classes && x.price ? ` · ${t('ps_per_class', { p: money(Math.round(x.price / x.classes)) })}` : ''}</span>
              </button>
            ))}
            <button type="button" onClick={() => setPanel({ kind: 'tariff' })} style={{ flex: '0 0 150px', minHeight: 110, borderRadius: 16, border: '1.5px dashed #C9CBD0', background: 'transparent', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, color: C.ink2, cursor: 'pointer' }}>{t('ps_tariff_add')}</button>
          </div>
          {!tariffs.length && <div style={{ padding: '12px 16px', borderRadius: 14, background: C.soft, color: C.ink2, fontSize: 14 }}>{t('ps_no_tariffs')}</div>}
          {tab === 'online' && (
            <Card style={{ overflow: 'hidden' }}>
              {!online ? <Empty text={t('loading')} /> : !online.items.length ? <Empty text={t('op_empty')} /> : (
                <Table cols={[t('ps_c_student'), t('ps_c_pass'), t('op_c_sum'), t('op_c_via'), t('op_c_when'), '']}
                  widths={['minmax(160px, 1.6fr)', 'minmax(0, 1.2fr)', '110px', '90px', '130px', '170px']}
                  rows={online.items} rowKey={(p) => p.id} rowHeight={54}
                  render={(p) => [
                    <><Avatar name={p.client_name || '?'} size={30} /><span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><b>{p.client_name || '—'}</b><span style={{ fontSize: 12, color: C.hint }}>{p.no}{p.test ? ' · test' : ''}</span></span></>,
                    p.tariff, <b>{money(p.amount)}</b>, p.provider || '—', <span style={{ color: C.hint }}>{p.paid_at ? shortDate(p.paid_at, lang) : '—'}</span>,
                    p.status === 'paid'
                      ? <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Badge kind="green">{t('op_paid')}</Badge>
                        <button type="button" onClick={() => refund(p)} style={{ border: 'none', background: 'none', color: C.red, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{t('op_refund')}</button></span>
                      : <Badge kind="orange">{t('op_refunded')}</Badge>,
                  ]} />
              )}
            </Card>
          )}
          {tab === 'passes' && <Card style={{ overflow: 'hidden' }}>
            <div style={{ padding: '14px 16px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', borderBottom: `1px solid ${C.line}` }}>
              {(['active', 'ending', 'unpaid', 'done'] as Filter[]).map((f) => <Chip key={f} on={filter === f} count={list?.counts[f]} onClick={() => setFilter(f)}>{t(`ps_f_${f}` as any)}</Chip>)}
              <span style={{ marginLeft: 'auto' }} /><SearchInput value={q} onChange={setQ} placeholder={t('ps_c_student')} width={200} />
            </div>
            {!list ? <Empty text={t('loading')} /> : !list.items.length ? <Empty text={t('ps_empty')} /> : (
              <Table cols={[t('ps_c_student'), t('ps_c_pass'), t('ps_c_left'), t('ps_c_term'), t('ps_c_pay'), '']}
                widths={['minmax(160px, 1.6fr)', 'minmax(0, 1.2fr)', '110px', '120px', '100px', '150px']}
                rows={list.items} rowKey={(p) => p.id} selected={panel?.kind === 'pass' ? panel.id : null} onRow={(p) => setPanel({ kind: 'pass', id: p.id })} rowHeight={58}
                render={(p) => [
                  <><Avatar name={p.client_name || '?'} size={32} /><b style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.client_name || '—'}</b></>,
                  p.name,
                  p.classes == null ? <b>∞</b> : <span style={{ display: 'flex', flexDirection: 'column', gap: 5, width: '100%' }}><b>{t('ps_left_of', { a: p.left ?? 0, b: p.classes })}</b><PassMeter left={p.left ?? 0} total={p.classes} /></span>,
                  <span style={{ color: C.hint }}>{term(p)}</span>,
                  <span style={{ color: p.paid ? C.hint : C.red }}>{p.paid ? t(p.pay_method === 'transfer' ? 'ps_transfer' : p.pay_method === 'online' ? 'op_online' : 'ps_cash') : t('ps_unpaid')}</span>,
                  status(p),
                ]} />
            )}
          </Card>}
          <Card>
            <div style={{ padding: 18, display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <span style={{ flex: '1 1 300px', fontSize: 13, color: C.hint, lineHeight: 1.5 }}><b style={{ color: C.ink, fontSize: 15 }}>{t('ps_rules')}</b><br />{t('ps_rules_text')}</span>
              {settings && (
                <span style={{ flex: '1 1 300px', display: 'flex', gap: 10, alignItems: 'center', fontSize: 14 }}>
                  <Toggle on={settings.charge_no_show} label={t('ps_no_show')} onChange={(v) => setOpt({ charge_no_show: v })} />
                  <span><b>{t('ps_no_show')}</b><br /><span style={{ fontSize: 12, color: C.hint }}>{t('ps_no_show_hint')}</span></span>
                </span>
              )}
              {settings && (
                <span style={{ flex: '1 1 100%', display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, paddingTop: 12, borderTop: `1px solid ${C.line}` }}>
                  <Toggle on={settings.online_pay} label={t('op_title')} onChange={(v) => setOpt({ online_pay: v })} />
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><b>{t('op_title')}</b>
                    <span style={{ fontSize: 12, color: C.hint }}>{t('op_hint')}</span>
                    {!settings.online_ready
                      ? <span style={{ fontSize: 12, color: C.red }}>{t('op_not_ready')}</span>
                      : <span style={{ fontSize: 12, color: settings.online_test ? C.warn : C.ink2 }}>{t(settings.online_test ? 'op_test' : 'op_live', { p: settings.provider || 'Click / Payme' })}</span>}
                  </span>
                </span>
              )}
            </div>
          </Card>
        </div>
        {panel && (
          <SidePanel width={420}>
            {panel.kind === 'tariff' && <TariffForm key={panel.tariff?.id || 'new'} tariff={panel.tariff} groups={groups} onClose={() => setPanel(null)} onSaved={() => { loadTariffs(); setPanel(null); }} />}
            {panel.kind === 'issue' && <IssueForm tariffs={tariffs} student={panel.student} onClose={() => setPanel(null)} onDone={() => { setPanel(null); refresh(); }} />}
            {panel.kind === 'pass' && <PassDetail id={panel.id} onClose={() => setPanel(null)} onChanged={refresh} />}
          </SidePanel>
        )}
      </Body>
    </>
  );
};

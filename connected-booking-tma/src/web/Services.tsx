// Раздел «Услуги»: все услуги по мастерам, правка и добавление в панели справа.
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { API_BASE, CurrentMaster, Service, deleteService, fetchMyBusiness, fetchServices, updateService } from '../helpers/api';
import { C, btn } from './ui';
import { Avatar, Body, Card, CloseX, Empty, SearchInput, SidePanel, Table, TopBar, field, fieldLabel, money, selectStyle, useT } from './kit';

type Person = { id: number; name: string; avatar_url?: string };
type Draft = { id?: number; master: number; name: string; price: string; duration: number; description: string; rebook: number | null; rebookDefault: number };

const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240];
const REBOOK = [0, 14, 21, 28, 35, 42, 56, 84];

async function createService(d: { master_id: number; name: string; price: number | null; duration: number; description: string; rebook_days: number | null }) {
  const res = await fetch(`${API_BASE}/services/create_by_master/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || '');
  return res.json();
}

export const ServicesSection: React.FC<{ me: CurrentMaster; team: boolean; classFirst: boolean }> = ({ me, team, classFirst }) => {
  const { t } = useT();
  const [people, setPeople] = useState<Person[]>([]);
  const [services, setServices] = useState<Service[] | null>(null);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const list: Person[] = team
      ? ((await fetchMyBusiness().catch(() => null))?.members || []).map((m) => ({ id: m.id, name: m.name, avatar_url: m.avatar_url }))
      : [{ id: me.id, name: me.name, avatar_url: me.avatar_url }];
    setPeople(list.length ? list : [{ id: me.id, name: me.name }]);
    const all = await Promise.all((list.length ? list : [{ id: me.id }]).map((p) => fetchServices(p.id).catch(() => [] as Service[])));
    setServices(all.flat());
  }, [team, me.id, me.name, me.avatar_url]);
  useEffect(() => { load(); }, [load]);

  const dur = (m: number | null) => {
    if (!m) return '—';
    const h = Math.floor(m / 60); const mm = m % 60;
    return [h ? t('sv_hours', { h }) : '', mm ? t('sv_min', { m: mm }) : ''].filter(Boolean).join(' ');
  };
  const weeks = (d: number) => (d ? t('sv_weeks', { n: Math.round(d / 7) }) : t('sv_rebook_off'));

  const groups = useMemo(() => people
    .filter((p) => !only || p.id === only)
    .map((p) => ({ p, items: (services || []).filter((s) => s.master === p.id && (!q || s.name.toLowerCase().includes(q.trim().toLowerCase()))) }))
    .filter((g) => g.items.length || (!q && !only) || g.p.id === only), [people, services, q, only]);

  const edit = (s: Service) => setDraft({
    id: s.id, master: s.master, name: s.name, price: s.price != null ? String(s.price) : '', duration: s.duration || 60,
    description: s.description || '', rebook: s.rebook_days ?? null, rebookDefault: s.rebook_default ?? 0,
  });
  const create = (master: number) => setDraft({ master, name: '', price: '', duration: 60, description: '', rebook: null, rebookDefault: 0 });

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) { alert(t('sv_need_name')); return; }
    const price = draft.price.trim() ? Number(draft.price.replace(/\s/g, '')) : null;
    setBusy(true);
    try {
      if (draft.id) await updateService(draft.id, { name: draft.name.trim(), price, duration: draft.duration, description: draft.description.trim(), rebook_days: draft.rebook });
      else await createService({ master_id: draft.master, name: draft.name.trim(), price, duration: draft.duration, description: draft.description.trim(), rebook_days: draft.rebook });
      setDraft(null);
      load();
    } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!draft?.id || !window.confirm(t('sv_delete_q', { name: draft.name }))) return;
    try { await deleteService(draft.id); setDraft(null); load(); } catch (e: any) { alert(e?.message || t('err')); }
  };

  const count = (services || []).length;
  return (
    <>
      <TopBar title={t('services')} sub={services ? t('sv_count', { n: count }) : ''}>
        <SearchInput value={q} onChange={setQ} placeholder={t('sv_search')} width={240} />
        {people.length > 1 && (
          <select value={only} onChange={(e) => setOnly(Number(e.target.value))} style={selectStyle} aria-label={t('c_master')}>
            <option value={0}>{t('all_masters')}</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <button type="button" style={btn('green', 38)} onClick={() => create(only || me.id)}>{t('sv_add')}</button>
      </TopBar>
      <Body>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {classFirst && <div style={{ padding: '12px 16px', borderRadius: 14, background: C.soft, color: C.ink2, fontSize: 14, lineHeight: 1.45 }}>{t('sv_classes')}</div>}
          <Card style={{ overflow: 'hidden' }}>
            {services === null ? <Empty text={t('loading')} /> : groups.length === 0 ? <Empty text={q ? t('not_found') : t('sv_empty')} /> : groups.map(({ p, items }, gi) => (
              <div key={p.id} style={{ borderTop: gi ? `1px solid ${C.line}` : 'none' }}>
                {people.length > 1 && (
                  <div style={{ padding: '14px 16px 6px', display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Avatar name={p.name} size={28} url={p.avatar_url} />
                    <b style={{ fontSize: 15 }}>{p.name}</b>
                    <span style={{ fontSize: 13, color: C.hint }}>{t('sv_count', { n: items.length })}</span>
                    <button type="button" onClick={() => create(p.id)} style={{ marginLeft: 'auto', border: 'none', background: 'none', color: C.ink2, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{t('sv_add_short')}</button>
                  </div>
                )}
                {items.length ? (
                  <Table cols={[t('c_service'), t('sv_duration'), t('sv_price'), t('sv_rebook'), '']}
                    widths={['minmax(0, 2fr)', '130px', '130px', '150px', '30px']}
                    rows={items} rowKey={(s) => s.id} selected={draft?.id ?? null} onRow={edit}
                    render={(s) => [
                      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><b>{s.name}</b>
                        {s.description && <span style={{ fontSize: 12, color: C.hint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.description}</span>}</span>,
                      dur(s.duration),
                      s.price != null ? `${money(s.price)} ${t('sum')}` : '—',
                      <span style={{ color: C.hint }}>{weeks(s.rebook_days ?? s.rebook_default ?? 0)}</span>,
                      <span style={{ color: C.hint, marginLeft: 'auto' }}>✎</span>,
                    ]} />
                ) : <div style={{ padding: '4px 16px 16px', fontSize: 13, color: C.hint }}>{t('sv_empty')}</div>}
              </div>
            ))}
          </Card>
        </div>
        {draft && (
          <SidePanel width={400}>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <b style={{ fontSize: 18 }}>{draft.id ? draft.name || t('sv_new') : t('sv_new')}</b>
                <CloseX onClick={() => setDraft(null)} label={t('close')} />
              </div>
              {people.length > 1 && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('c_master')}</span>
                  <select value={draft.master} disabled={!!draft.id} onChange={(e) => setDraft({ ...draft, master: Number(e.target.value) })} style={field}>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select></label>
              )}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('sv_name')}</span>
                <input autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={field} /></label>
              <div style={{ display: 'flex', gap: 12 }}>
                <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('sv_price_sum')}</span>
                  <input inputMode="numeric" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value.replace(/[^\d\s]/g, '') })} style={field} /></label>
                <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('sv_duration')}</span>
                  <select value={draft.duration} onChange={(e) => setDraft({ ...draft, duration: Number(e.target.value) })} style={field}>
                    {[...new Set([...DURATIONS, draft.duration])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{dur(m)}</option>)}
                  </select></label>
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('sv_desc')}</span>
                <textarea rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  style={{ ...field, height: 'auto', padding: '10px 12px', resize: 'vertical', lineHeight: 1.45 }} /></label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('sv_rebook')}</span>
                <select value={draft.rebook ?? ''} onChange={(e) => setDraft({ ...draft, rebook: e.target.value === '' ? null : Number(e.target.value) })} style={field}>
                  <option value="">{t('sv_rebook_default', { v: weeks(draft.rebookDefault) })}</option>
                  {REBOOK.map((d) => <option key={d} value={d}>{weeks(d)}</option>)}
                </select>
                <span style={{ fontSize: 12, color: C.hint }}>{t('sv_rebook_hint')}</span></label>
              <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
                {draft.id && <button type="button" style={btn('red', 40)} onClick={remove}>{t('sv_delete')}</button>}
                <span style={{ flex: 1 }} />
                <button type="button" style={btn('line', 40)} onClick={() => setDraft(null)}>{t('sv_cancel')}</button>
                <button type="button" style={btn('green', 40)} disabled={busy} onClick={save}>{busy ? '…' : t('save')}</button>
              </div>
            </div>
          </SidePanel>
        )}
      </Body>
    </>
  );
};

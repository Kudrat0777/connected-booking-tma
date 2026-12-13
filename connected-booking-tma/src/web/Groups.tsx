// «Группы» инструктора: карточки групп и правка справа (дни, время, места, цена, адрес, закрытие записи).
import React, { useCallback, useEffect, useState } from 'react';

import { ClassGroup, ClassManage, deleteGroup, fetchClassAnalytics, fetchClassManage, saveGroup } from '../helpers/classes';
import { C, btn } from './ui';
import { Badge, Body, Card, CloseX, Empty, SidePanel, Toggle, TopBar, field, fieldLabel, money, useT } from './kit';

type Draft = Omit<ClassGroup, 'id'> & { id?: number };
const DURATIONS = [30, 45, 60, 75, 90, 120, 150];
const CUTOFFS = [0, 15, 30, 60, 120, 180, 360, 720, 1440];
const blank = (): Draft => ({ name: '', weekdays: [], start: '19:00', duration: 60, address: '', price: null, capacity: 12, cutoff_minutes: 60, format: 'hall' });

const DayChips: React.FC<{ value: number[]; onChange?: (v: number[]) => void; big?: boolean }> = ({ value, onChange, big }) => {
  const { t } = useT();
  return (
    <span style={{ display: 'flex', gap: 4 }}>
      {Array.from({ length: 7 }, (_, i) => {
        const on = value.includes(i);
        return (
          <button key={i} type="button" disabled={!onChange}
            onClick={() => onChange?.(on ? value.filter((x) => x !== i) : [...value, i].sort())}
            style={{
              width: big ? 42 : 30, height: big ? 36 : 24, borderRadius: 8, border: 'none', fontFamily: 'inherit', fontSize: big ? 14 : 12, fontWeight: 700,
              cursor: onChange ? 'pointer' : 'default', background: on ? C.green : C.page, color: on ? C.onGreen : C.hint,
            }}>{t(`wd${i}` as any)}</button>
        );
      })}
    </span>
  );
};

export const GroupsSection: React.FC<{ startNew?: boolean }> = ({ startNew }) => {
  const { t } = useT();
  const [data, setData] = useState<ClassManage | null>(null);
  const [fill, setFill] = useState<Record<number, number | null>>({});
  const [draft, setDraft] = useState<Draft | null>(startNew ? blank() : null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetchClassManage().then(setData).catch(() => setData(null));
    fetchClassAnalytics('month').then((a) => setFill(Object.fromEntries(a.groups.map((g) => [g.id, g.fill])))).catch(() => setFill({}));
  }, []);
  useEffect(load, [load]);

  const dur = (m: number) => (m % 60 === 0 ? t('sv_hours', { h: m / 60 }) : m > 60 ? `${t('sv_hours', { h: Math.floor(m / 60) })} ${t('sv_min', { m: m % 60 })}` : t('sv_min', { m }));
  const cutLabel = (m: number) => (m === 0 ? '0' : m % 60 === 0 ? t('sv_hours', { h: m / 60 }) : t('sv_min', { m }));
  const original = draft?.id ? data?.groups.find((g) => g.id === draft.id) : undefined;
  const changed = !!original && !!draft && (original.start !== draft.start || original.weekdays.join() !== draft.weekdays.join());

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim() || !draft.weekdays.length || !/^\d{2}:\d{2}$/.test(draft.start)) { alert(t('gr_err')); return; }
    if (changed && !window.confirm(t('gr_change_warn'))) return;
    const { id, ...body } = draft;
    setBusy(true);
    try {
      setData(await saveGroup({ ...body, name: body.name.trim(), address: body.address.trim() }, id));
      setDraft(null);
      load();
    } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!draft?.id || !window.confirm(t('gr_delete_q'))) return;
    try { setData(await deleteGroup(draft.id)); setDraft(null); } catch (e: any) { alert(e?.message || t('err')); }
  };

  const groups = data?.groups || [];
  const perWeek = groups.reduce((a, g) => a + g.weekdays.length, 0);
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <>
      <TopBar title={t('groups')} sub={data ? t('gr_sub', { g: groups.length, n: perWeek }) : ''}>
        <button type="button" style={btn('green', 38)} onClick={() => setDraft(blank())}>{t('cs_add_group')}</button>
      </TopBar>
      <Body>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!data ? <Card><Empty text={t('loading')} /></Card> : !groups.length && !draft ? <Card><Empty text={t('gr_empty')} /></Card> : groups.map((g) => (
            <Card key={g.id} style={{ boxShadow: draft?.id === g.id ? `0 0 0 2px ${C.green}` : 'none', cursor: 'pointer' }}>
              <div role="button" tabIndex={0} onClick={() => setDraft({ ...g })} onKeyDown={(e) => { if (e.key === 'Enter') setDraft({ ...g }); }}
                style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <b style={{ fontSize: 18 }}>{g.name}</b>
                  {fill[g.id] != null && <Badge kind="green">{t('gr_fill', { n: fill[g.id] as number })}</Badge>}
                  <span style={{ marginLeft: 'auto', color: C.hint }}>✎</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                  <DayChips value={g.weekdays} /><span style={{ fontSize: 15 }}><b>{g.start}</b> · {dur(g.duration)}</span>
                </div>
                <div style={{ display: 'flex', gap: 18, fontSize: 13, color: C.hint, flexWrap: 'wrap' }}>
                  <span>👥 {g.capacity ? t('gr_places', { n: g.capacity }) : t('gr_no_limit')}</span>
                  {g.price ? <span>💳 {money(g.price)} {t('sum')}</span> : null}
                  {g.format !== 'online' && <span>📍 {g.address || t('gr_addr_profile')}</span>}
                  {g.format && g.format !== 'hall' && <span>🎥 {t(g.format === 'online' ? 'gr_f_online' : 'gr_f_both')}</span>}
                </div>
              </div>
            </Card>
          ))}
          {data && (
            <button type="button" onClick={() => setDraft(blank())} style={{ height: 64, borderRadius: 16, border: '1.5px dashed #C9CBD0', background: 'transparent', fontFamily: 'inherit', fontSize: 15, fontWeight: 700, color: C.ink2, cursor: 'pointer' }}>{t('gr_new')}</button>
          )}
        </div>
        {draft && (
          <SidePanel width={420}>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <b style={{ fontSize: 18 }}>{draft.id ? original?.name || draft.name : t('gr_title_new')}</b>
                <CloseX onClick={() => setDraft(null)} label={t('close')} />
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('gr_name')}</span>
                <input autoFocus={!draft.id} value={draft.name} onChange={(e) => set({ name: e.target.value })} style={field} /></label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('gr_days')}</span>
                <DayChips big value={draft.weekdays} onChange={(v) => set({ weekdays: v })} /></div>
              <div style={{ display: 'flex', gap: 12 }}>
                <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('gr_start')}</span>
                  <input type="time" value={draft.start} onChange={(e) => set({ start: e.target.value })} style={field} /></label>
                <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('gr_duration')}</span>
                  <select value={draft.duration} onChange={(e) => set({ duration: Number(e.target.value) })} style={field}>
                    {[...new Set([...DURATIONS, draft.duration])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{dur(m)}</option>)}
                  </select></label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                <Toggle on={draft.capacity != null} label={t('gr_limit')} onChange={(v) => set({ capacity: v ? (original?.capacity || 12) : null })} />
                <span><b>{t('gr_limit')}</b><br /><span style={{ fontSize: 12, color: C.hint }}>{t('gr_limit_hint')}</span></span>
              </div>
              <div style={{ display: 'flex', gap: 12 }}>
                {draft.capacity != null && (
                  <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('gr_capacity')}</span>
                    <input type="number" min={1} max={1000} value={draft.capacity} onChange={(e) => set({ capacity: Math.max(1, Number(e.target.value) || 1) })} style={field} /></label>
                )}
                <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('gr_price')}</span>
                  <input inputMode="numeric" value={draft.price ?? ''} onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); set({ price: v ? Number(v) : null }); }} style={field} /></label>
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('gr_format')}</span>
                <select value={draft.format || 'hall'} onChange={(e) => set({ format: e.target.value as Draft['format'] })} style={field}>
                  {(['hall', 'online', 'both'] as const).map((f) => <option key={f} value={f}>{t(`gr_f_${f}`)}</option>)}
                </select>
                {(draft.format || 'hall') !== 'hall' && <span style={{ fontSize: 12, color: C.hint, lineHeight: 1.45 }}>{t('gr_f_hint')}</span>}</label>
              {draft.format !== 'online' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('gr_address')}</span>
                  <input value={draft.address} placeholder={t('gr_address_hint')} onChange={(e) => set({ address: e.target.value })} style={field} /></label>
              )}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('gr_cutoff')}</span>
                <select value={draft.cutoff_minutes} onChange={(e) => set({ cutoff_minutes: Number(e.target.value) })} style={field}>
                  {[...new Set([...CUTOFFS, draft.cutoff_minutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{cutLabel(m)}</option>)}
                </select></label>
              {changed && <div style={{ padding: '10px 12px', borderRadius: 10, background: C.warnSoft, color: '#8A4B00', fontSize: 12, lineHeight: 1.45 }}>{t('gr_change_warn')}</div>}
              <div style={{ display: 'flex', gap: 8 }}>
                {draft.id && <button type="button" style={btn('red', 40)} onClick={remove}>{t('gr_delete')}</button>}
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

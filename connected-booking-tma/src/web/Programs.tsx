// «Программы» инструктора: круг программ (перетаскивание, «Сделать следующей»), особые дни,
// перерывы с сообщением ученикам и уведомления.
import React, { useCallback, useEffect, useState } from 'react';

import {
  ClassManage, ClassPause, ClassProgram, ClassRule, createPause, deletePause, fetchClassManage, fetchPauses, previewPause,
  saveClassOptions, savePrograms, saveRules,
} from '../helpers/classes';
import { C, addDays, btn, isoDay, localeOf } from './ui';
import { Badge, Body, Card, Empty, Seg, Toggle, TopBar, field, fieldLabel, useT } from './kit';

const textarea: React.CSSProperties = { ...field, height: 'auto', padding: '10px 12px', resize: 'vertical', lineHeight: 1.45 };

/** Карточка-редактор: название + описание */
const Editor: React.FC<{ title: string; description: string; extra?: React.ReactNode; onSave: (title: string, description: string) => void; onCancel: () => void; onDelete?: () => void }> = ({ title, description, extra, onSave, onCancel, onDelete }) => {
  const { t } = useT();
  const [a, setA] = useState(title);
  const [b, setB] = useState(description);
  return (
    <div style={{ padding: 14, borderRadius: 12, border: `1.5px solid ${C.green}`, display: 'flex', flexDirection: 'column', gap: 10, background: '#fff' }}>
      {extra}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('pr_title')}</span>
        <input autoFocus value={a} onChange={(e) => setA(e.target.value)} style={field} /></label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('pr_desc')}</span>
        <textarea rows={2} value={b} onChange={(e) => setB(e.target.value)} style={textarea} /></label>
      <div style={{ display: 'flex', gap: 8 }}>
        {onDelete && <button type="button" style={btn('red', 36)} onClick={onDelete}>{t('sv_delete')}</button>}
        <span style={{ flex: 1 }} />
        <button type="button" style={btn('line', 36)} onClick={onCancel}>{t('sv_cancel')}</button>
        <button type="button" style={btn('green', 36)} disabled={!a.trim()} onClick={() => onSave(a.trim(), b.trim())}>{t('save')}</button>
      </div>
    </div>
  );
};

const ProgramsCard: React.FC<{ data: ClassManage; onData: (d: ClassManage) => void }> = ({ data, onData }) => {
  const { t } = useT();
  const [edit, setEdit] = useState<number | 'new' | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const list = data.programs;
  const next = list.length ? data.next_index % list.length : 0;

  const commit = async (programs: ClassProgram[], nextIndex: number | undefined) => {
    try { onData(await savePrograms(programs, nextIndex)); } catch (e: any) { alert(e?.message || t('err')); }
  };
  // Перестановка: «следующая» остаётся той же программой
  const moveTo = (from: number, to: number) => {
    if (from === to) return;
    const items = list.map((p, i) => ({ p, i }));
    const [x] = items.splice(from, 1);
    items.splice(to, 0, x);
    commit(items.map((y) => y.p), items.findIndex((y) => y.i === next));
  };
  const remove = (i: number) => {
    if (!window.confirm(t('pr_delete_q', { name: list[i].title }))) return;
    const programs = list.filter((_, j) => j !== i);
    setEdit(null);
    commit(programs, programs.length ? (i < next ? next - 1 : next % programs.length) : undefined);
  };

  return (
    <Card style={{ flex: 1, minWidth: 0 }}>
      <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <b style={{ fontSize: 16 }}>{t('pr_rotation')}</b><span style={{ fontSize: 13, color: C.hint }}>{t('pr_rotation_hint')}</span>
        </div>
        {list.map((p, i) => edit === i ? (
          <Editor key={i} title={p.title} description={p.description} onCancel={() => setEdit(null)} onDelete={() => remove(i)}
            onSave={(title, description) => { setEdit(null); commit(list.map((x, j) => (j === i ? { title, description } : x)), next); }} />
        ) : (
          <div key={i} draggable onDragStart={() => setDrag(i)} onDragEnd={() => { setDrag(null); setOver(null); }}
            onDragOver={(e) => { e.preventDefault(); setOver(i); }} onDrop={(e) => { e.preventDefault(); if (drag != null) moveTo(drag, i); setDrag(null); setOver(null); }}
            style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12,
              border: `1px solid ${i === next ? '#BFE6CE' : C.line}`, background: i === next ? C.soft : '#fff',
              opacity: drag === i ? 0.4 : 1, boxShadow: over === i && drag !== i ? `0 -2px 0 ${C.green}` : 'none',
            }}>
            <span title={t('pr_rotation_hint')} style={{ color: '#B0B3B8', fontSize: 16, cursor: 'grab' }}>⠿</span>
            <span style={{ width: 26, height: 26, borderRadius: 13, background: C.page, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, flex: '0 0 auto' }}>{i + 1}</span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <b style={{ fontSize: 14 }}>{p.title}</b>
              {p.description && <span style={{ fontSize: 12, color: C.hint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.description}</span>}
            </span>
            {i === next ? <Badge kind="green">{t('pr_next')}</Badge> : (
              <button type="button" onClick={() => commit(list, i)} style={{ border: 'none', background: 'none', color: C.ink2, fontWeight: 700, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>{t('pr_make_next')}</button>
            )}
            <button type="button" aria-label={t('pr_up')} disabled={i === 0} onClick={() => moveTo(i, i - 1)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: C.hint, opacity: i === 0 ? 0.3 : 1 }}>↑</button>
            <button type="button" aria-label={t('pr_down')} disabled={i === list.length - 1} onClick={() => moveTo(i, i + 1)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: C.hint, opacity: i === list.length - 1 ? 0.3 : 1 }}>↓</button>
            <button type="button" aria-label="✎" onClick={() => setEdit(i)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: C.hint }}>✎</button>
          </div>
        ))}
        {edit === 'new' ? (
          <Editor title="" description="" onCancel={() => setEdit(null)}
            onSave={(title, description) => { setEdit(null); commit([...list, { title, description }], list.length ? next : 0); }} />
        ) : (
          <button type="button" onClick={() => setEdit('new')} style={{ height: 44, borderRadius: 12, border: '1.5px dashed #C9CBD0', background: 'transparent', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, color: C.ink2, cursor: 'pointer' }}>{t('pr_add')}</button>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingTop: 10, borderTop: `1px solid ${C.line}`, fontSize: 14, flexWrap: 'wrap' }}>
          <b>{t('pr_advance')}</b>
          <Seg items={[{ key: 'day', label: t('pr_by_day') }, { key: 'week', label: t('pr_by_week') }]} value={data.advance}
            onChange={(v) => saveClassOptions({ advance: v }).then(onData).catch(() => alert(t('err')))} />
        </div>
      </div>
    </Card>
  );
};

const RulesCard: React.FC<{ data: ClassManage; onData: (d: ClassManage) => void }> = ({ data, onData }) => {
  const { t } = useT();
  const [edit, setEdit] = useState<number | 'new' | null>(null);
  const [kind, setKind] = useState<ClassRule['kind']>('weekly');
  const [weekday, setWeekday] = useState(4);
  const rules = data.rules;
  const label = (r: Pick<ClassRule, 'kind' | 'weekday'>) => t(r.kind === 'weekly' ? 'pr_every' : 'pr_last_of', { day: t(`wdl${r.weekday}` as any) });
  const commit = async (list: ClassRule[]) => {
    try { onData(await saveRules(list)); setEdit(null); } catch (e: any) { alert(e?.message || t('err')); }
  };
  const open = (i: number | 'new') => {
    const r = i === 'new' ? null : rules[i];
    setKind(r?.kind || 'weekly'); setWeekday(r?.weekday ?? 4); setEdit(i);
  };
  const picker = (
    <div style={{ display: 'flex', gap: 8 }}>
      <select value={kind} onChange={(e) => setKind(e.target.value as ClassRule['kind'])} style={{ ...field, flex: 1 }}>
        <option value="weekly">{t('pr_weekly')}</option><option value="last">{t('pr_last')}</option>
      </select>
      <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} style={{ ...field, flex: 1 }}>
        {Array.from({ length: 7 }, (_, i) => <option key={i} value={i}>{t(`wdl${i}` as any)}</option>)}
      </select>
    </div>
  );
  return (
    <Card>
      <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b style={{ fontSize: 16 }}>{t('pr_special')}</b>
        <span style={{ fontSize: 12, color: C.hint, lineHeight: 1.45 }}>{t('pr_special_hint')}</span>
        {rules.map((r, i) => edit === i ? (
          <Editor key={`${r.kind}${r.weekday}`} title={r.title} description={r.description} extra={picker} onCancel={() => setEdit(null)}
            onDelete={() => commit(rules.filter((_, j) => j !== i))}
            onSave={(title, description) => commit([...rules.filter((x, j) => j !== i && !(x.kind === kind && x.weekday === weekday)), { kind, weekday, title, description }])} />
        ) : (
          <button key={`${r.kind}${r.weekday}`} type="button" onClick={() => open(i)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, border: `1px solid ${C.line}`, background: '#fff', fontSize: 13, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: C.ink }}>
            ⭐<span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><b>{label(r)}</b><span style={{ color: C.hint }}>{r.title}</span></span><span style={{ color: C.hint }}>✎</span>
          </button>
        ))}
        {edit === 'new' ? (
          <Editor title="" description="" extra={picker} onCancel={() => setEdit(null)}
            onSave={(title, description) => commit([...rules.filter((x) => !(x.kind === kind && x.weekday === weekday)), { kind, weekday, title, description }])} />
        ) : (
          <button type="button" onClick={() => open('new')} style={{ alignSelf: 'flex-start', border: 'none', background: 'none', padding: 0, fontSize: 13, fontWeight: 700, color: C.ink2, cursor: 'pointer', fontFamily: 'inherit' }}>{t('pr_add_rule')}</button>
        )}
      </div>
    </Card>
  );
};

const PausesCard: React.FC<{ data: ClassManage; startOpen?: boolean; onChanged: () => void }> = ({ data, startOpen, onChanged }) => {
  const { t, lang } = useT();
  const today = isoDay(new Date());
  const [items, setItems] = useState<ClassPause[] | null>(null);
  const [open, setOpen] = useState(!!startOpen);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 1));
  const [picked, setPicked] = useState<number[]>([]);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [affected, setAffected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { fetchPauses().then(setItems).catch(() => setItems([])); }, []);
  useEffect(load, [load]);
  useEffect(() => {
    if (!open || !from || !to || from > to) { setAffected(null); return undefined; }
    let alive = true;
    const id = window.setTimeout(() => previewPause({ start_date: from, end_date: to, groups: picked })
      .then((r) => alive && setAffected(r.affected)).catch(() => alive && setAffected(null)), 250);
    return () => { alive = false; window.clearTimeout(id); };
  }, [open, from, to, picked]);

  const date = (iso: string) => new Date(`${iso}T12:00:00+05:00`).toLocaleDateString(localeOf(lang), { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'short' });
  const range = (p: ClassPause) => (p.start_date === p.end_date ? date(p.start_date) : `${date(p.start_date)} – ${date(p.end_date)}`);
  const save = async () => {
    if (!from || !to || from > to) { alert(t('pr_dates_err')); return; }
    setBusy(true);
    try {
      await createPause({ start_date: from, end_date: to, groups: picked, note: note.trim(), message: message.trim() });
      setOpen(false); setNote(''); setMessage(''); setPicked([]);
      load(); onChanged();
    } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };
  const remove = async (p: ClassPause) => {
    if (!window.confirm(t('pr_delete_pause_q'))) return;
    try { await deletePause(p.id); load(); onChanged(); } catch (e: any) { alert(e?.message || t('err')); }
  };

  return (
    <Card>
      <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <b style={{ fontSize: 16 }}>{t('pr_pauses')}</b>
          {!open && <button type="button" style={{ ...btn('line', 30), marginLeft: 'auto', fontSize: 13 }} onClick={() => setOpen(true)}>{t('pr_add_pause')}</button>}
        </div>
        <span style={{ fontSize: 12, color: C.hint, lineHeight: 1.45 }}>{t('pr_pauses_hint')}</span>
        {open && (
          <div style={{ padding: 14, borderRadius: 12, border: `1.5px solid ${C.green}`, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('pr_from')}</span>
                <input type="date" value={from} min={today} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} style={field} /></label>
              <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('pr_to')}</span>
                <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} style={field} /></label>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {[{ id: 0, name: t('pr_all_groups') }, ...data.groups].map((g) => {
                const on = g.id === 0 ? !picked.length : picked.includes(g.id);
                return (
                  <button key={g.id} type="button" onClick={() => setPicked(g.id === 0 ? [] : on ? picked.filter((x) => x !== g.id) : [...picked, g.id])}
                    style={{ height: 30, padding: '0 12px', borderRadius: 15, border: `1px solid ${on ? '#BFE6CE' : C.line}`, background: on ? C.soft : '#fff', color: on ? C.ink2 : C.ink, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{g.name}</button>
                );
              })}
            </div>
            <input value={note} placeholder={t('pr_note_ph')} aria-label={t('pr_note')} onChange={(e) => setNote(e.target.value)} style={field} />
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={fieldLabel}>{t('pr_message')}</span>
              <textarea rows={2} value={message} placeholder={t('pr_message_ph')} onChange={(e) => setMessage(e.target.value)} style={textarea} /></label>
            {affected != null && (
              <span style={{ padding: '8px 10px', borderRadius: 10, fontSize: 12, background: affected ? C.warnSoft : C.page, color: affected ? '#8A4B00' : C.hint }}>
                {affected ? t('pr_affected', { n: affected }) : t('pr_affected_none')}
              </span>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" style={btn('line', 36)} onClick={() => setOpen(false)}>{t('sv_cancel')}</button>
              <button type="button" style={btn('green', 36)} disabled={busy} onClick={save}>{busy ? '…' : t('pr_save_pause')}</button>
            </div>
          </div>
        )}
        {items === null ? null : items.length === 0 && !open ? <span style={{ fontSize: 13, color: C.hint }}>{t('pr_no_pauses')}</span> : items.map((p) => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, background: C.page, fontSize: 13 }}>
            ⏸<span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <b>{range(p)}{p.note ? ` · ${p.note}` : ''}</b>
              <span style={{ color: C.hint }}>{[p.groups.length ? p.groups.map((g) => g.name).join(', ') : t('pr_all_groups'), p.message ? `«${p.message}»` : ''].filter(Boolean).join(' · ')}</span>
            </span>
            <button type="button" onClick={() => remove(p)} style={{ border: 'none', background: 'none', color: C.red, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{t('sv_delete')}</button>
          </div>
        ))}
      </div>
    </Card>
  );
};

export const ProgramsSection: React.FC<{ openPause?: boolean }> = ({ openPause }) => {
  const { t } = useT();
  const [data, setData] = useState<ClassManage | null>(null);
  const load = useCallback(() => { fetchClassManage().then(setData).catch(() => setData(null)); }, []);
  useEffect(load, [load]);
  const opt = (o: Parameters<typeof saveClassOptions>[0]) => saveClassOptions(o).then(setData).catch(() => alert(t('err')));

  return (
    <>
      <TopBar title={t('programs')} sub={t('pr_sub')} />
      <Body>
        {!data ? <Card style={{ flex: 1 }}><Empty text={t('loading')} /></Card> : (
          <>
            <ProgramsCard data={data} onData={setData} />
            <div style={{ width: 420, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <RulesCard data={data} onData={setData} />
              <PausesCard data={data} startOpen={openPause} onChanged={load} />
              <Card>
                <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14 }}>
                  <b style={{ fontSize: 16 }}>{t('pr_notify')}</b>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <Toggle on={data.push_enabled} label={t('pr_push')} onChange={(v) => opt({ push_enabled: v })} />
                    <span><b>{t('pr_push')}</b><br /><span style={{ fontSize: 12, color: C.hint }}>{t('pr_push_hint', { n: data.subscribers })}</span></span>
                  </div>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <Toggle on={data.notify_signups} label={t('pr_signups')} onChange={(v) => opt({ notify_signups: v })} />
                    <span><b>{t('pr_signups')}</b><br /><span style={{ fontSize: 12, color: C.hint }}>{t('pr_signups_hint')}</span></span>
                  </div>
                  {([['notify_summary', 'pr_summary', 'pr_summary_hint'], ['miss_nudge', 'pr_nudge', 'pr_nudge_hint']] as const).map(([key, label, hint]) => (
                    <div key={key} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <Toggle on={!!data[key]} label={t(label)} onChange={(v) => opt({ [key]: v })} />
                      <span><b>{t(label)}</b><br /><span style={{ fontSize: 12, color: C.hint }}>{t(hint)}</span></span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </>
        )}
      </Body>
    </>
  );
};

// «Рассылки»: история со статистикой и новая рассылка с превью сообщения в Telegram.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { API_BASE, CurrentMaster } from '../helpers/api';
import { ClassDay, ClassGroup, fetchClassManage } from '../helpers/classes';
import { CLIENT_BOT_USERNAME } from '../helpers/links';
import { C, addDays, btn, isoDay, localeOf } from './ui';
import { Badge, Body, Card, CloseX, Empty, Seg, SidePanel, Table, TopBar, field, useT } from './kit';

type Kind = 'tomorrow' | 'miss' | 'promo' | 'pause' | 'custom' | 'slots';
type Audience = 'all' | 'active' | 'lost' | 'new' | 'group' | 'subscribers' | 'idle' | 'free' | 'manual';
type Item = {
  id: number; kind: Kind; audience: Audience; group: string; text: string; photo: string; status: 'scheduled' | 'sending' | 'sent' | 'canceled';
  scheduled_at: string; sent_at: string | null; sent: number; delivered: number; clicked: number; booked: number; opted_out: number; booked_names: string[];
};
type Preview = { will_get: number; total: number; no_telegram: number; opted_out: number; recent: number };

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  const res = await fetch(`${API_BASE}/${path}`, {
    method, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    headers: isForm || body === undefined ? undefined : { 'Content-Type': 'application/json' },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.detail || '');
  return data;
}

const KIND_ICON: Record<Kind, string> = { tomorrow: '📅', miss: '💌', promo: '🎁', pause: '⏸', custom: '✍️', slots: '🕐' };
const esc = (s: string) => s.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch] as string));

// ---------------- Новая рассылка ----------------

const Composer: React.FC<{ me: CurrentMaster; classFirst: boolean; onDone: () => void; onBack: () => void }> = ({ me, classFirst, onDone, onBack }) => {
  const { t } = useT();
  const kinds: Kind[] = classFirst ? ['tomorrow', 'miss', 'promo', 'pause', 'custom'] : ['miss', 'promo', 'pause', 'custom'];
  const audiences: Audience[] = classFirst ? ['all', 'active', 'lost', 'new', 'group', 'subscribers'] : ['all', 'active', 'lost', 'new'];
  const [kind, setKind] = useState<Kind>(kinds[0]);
  const [audience, setAudience] = useState<Audience>(kinds[0] === 'tomorrow' ? 'active' : 'lost');
  const [groups, setGroups] = useState<ClassGroup[]>([]);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [text, setText] = useState(t(`bc_t_${kinds[0]}` as any));
  const [photo, setPhoto] = useState<File | null>(null);
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState(`${isoDay(new Date())}T19:00`);
  const [counts, setCounts] = useState<Partial<Record<Audience, Preview>>>({});
  const [tomorrow, setTomorrow] = useState<ClassDay | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : ''), [photo]);

  useEffect(() => {
    if (!classFirst) return;
    fetchClassManage().then((d) => { setGroups(d.groups); setGroupId(d.groups[0]?.id ?? null); }).catch(() => undefined);
    call<{ days: ClassDay[] }>(`class-manage/week/?from=${addDays(isoDay(new Date()), 1)}&days=1`).then((w) => setTomorrow(w.days[0] || null)).catch(() => undefined);
  }, [classFirst]);
  useEffect(() => {
    audiences.forEach((a) => {
      if (a === 'group' && !groupId) return;
      call<Preview>('broadcasts/preview/', 'POST', { audience: a, group_id: groupId }).then((p) => setCounts((c) => ({ ...c, [a]: p }))).catch(() => undefined);
    });
  }, [groupId]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickKind = (k: Kind) => { setKind(k); setText(t(`bc_t_${k}` as any)); if (k === 'miss') setAudience('lost'); if (k === 'tomorrow') setAudience('active'); };
  const pv = counts[audience];
  const payload = () => ({ kind, audience, group_id: audience === 'group' ? groupId : null, text });
  const test = async () => {
    try { await call('broadcasts/test/', 'POST', payload()); setNote(t('bc_test_ok', { bot: CLIENT_BOT_USERNAME })); } catch (e: any) { alert(e?.message || t('err')); }
  };
  const submit = async () => {
    if (!later && !window.confirm(t('bc_send_q', { n: pv?.will_get ?? 0 }))) return;
    setBusy(true);
    try {
      const form = new FormData();
      Object.entries(payload()).forEach(([k, v]) => { if (v !== null && v !== undefined) form.append(k, String(v)); });
      if (later) form.append('scheduled_at', new Date(`${when}:00+05:00`).toISOString());
      if (photo) form.append('photo', photo);
      await call('broadcasts/', 'POST', form);
      onDone();
    } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };

  // Превью: подставляем пример имени и реальные занятия на завтра
  const sessionsHtml = (tomorrow?.sessions || []).filter((s) => s.state !== 'canceled' && (s.capacity == null || s.taken < s.capacity)).map((s) => {
    const tm = new Date(s.start).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
    return { line: `• <b>${tm} ${esc(s.name)}</b> — ${s.capacity ? `${s.capacity - s.taken}/${s.capacity}` : '✓'}`, btn: `✅ ${tm} ${s.name}` };
  });
  const bodyHtml = esc(text).replace(/\{имя\}/g, t('bc_sample')).replace('{места_на_завтра}', sessionsHtml.map((x) => x.line).join('\n') || '—').replace(/\n/g, '<br>');
  const showTomorrow = kind === 'tomorrow' || text.includes('{места_на_завтра}');

  const radio = (a: Audience) => {
    const on = audience === a;
    const p = counts[a];
    return (
      <button key={a} type="button" onClick={() => setAudience(a)} style={{
        display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', color: C.ink,
        border: on ? `2px solid ${C.green}` : `1px solid ${C.line}`, background: on ? C.soft : '#fff',
      }}>
        <span style={{ width: 20, height: 20, borderRadius: 10, flex: '0 0 auto', boxSizing: 'border-box', border: on ? `6px solid ${C.green}` : '2px solid #C9CBD0' }} />
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><b style={{ fontSize: 14 }}>{t(`bc_a_${a}` as any)}</b>
          <span style={{ fontSize: 12, color: C.hint }}>{t(`bc_a_${a}_s` as any)}</span></span>
        <b>{p ? p.will_get : '…'}</b>
      </button>
    );
  };

  return (
    <>
      <TopBar title={t('bc_new_title')}>
        <button type="button" onClick={onBack} style={{ ...btn('line', 34), order: -1 }}>{t('bc_back')}</button>
      </TopBar>
      <Body>
        <Card style={{ flex: 1, minWidth: 0 }}>
          <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><b style={{ fontSize: 15 }}>{t('bc_step1')}</b>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {kinds.map((k) => (
                  <button key={k} type="button" onClick={() => pickKind(k)} style={{
                    padding: '9px 14px', borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', color: C.ink,
                    border: kind === k ? `2px solid ${C.green}` : `1px solid ${C.line}`, background: kind === k ? C.soft : '#fff',
                  }}>{t(`bc_k_${k}` as any)}</button>
                ))}
              </div></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><b style={{ fontSize: 15 }}>{t('bc_step2')}</b>
              {audiences.map(radio)}
              {audience === 'group' && groups.length > 0 && (
                <select value={groupId ?? ''} onChange={(e) => setGroupId(Number(e.target.value))} style={field}>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.name} · {g.start}</option>)}
                </select>
              )}
              {pv && (
                <span style={{ fontSize: 12, color: C.hint }}>
                  <b style={{ color: C.ink }}>{t('bc_will_get', { n: pv.will_get, total: pv.total })}</b>
                  {[pv.no_telegram ? t('bc_excl_tg', { n: pv.no_telegram }) : '', pv.opted_out ? t('bc_excl_off', { n: pv.opted_out }) : '',
                    pv.recent ? t('bc_excl_recent', { n: pv.recent }) : ''].filter(Boolean).map((x) => ` · ${x}`).join('')}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><b style={{ fontSize: 15 }}>{t('bc_step3')}</b>
              <textarea rows={6} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} style={{ ...field, height: 'auto', padding: '10px 12px', resize: 'vertical', lineHeight: 1.5 }} />
              <span style={{ fontSize: 12, color: C.hint }}>{t('bc_vars')}</span>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                {photo ? <button type="button" style={btn('line', 32)} onClick={() => setPhoto(null)}>{t('bc_photo_del')}</button>
                  : <button type="button" style={{ ...btn('line', 32), borderStyle: 'dashed', color: C.ink2 }} onClick={() => fileInput.current?.click()}>{t('bc_photo')}</button>}
                <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { setPhoto(e.target.files?.[0] || null); e.target.value = ''; }} />
                <span style={{ fontSize: 13, color: C.hint }}>{t('bc_buttons')}</span>
                <Badge kind="green">{showTomorrow ? '✅ 08:00 …' : t('bc_btn_book')}</Badge><Badge>{t('bc_btn_off')}</Badge>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><b style={{ fontSize: 15 }}>{t('bc_step4')}</b>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <Seg items={[{ key: 'now', label: t('bc_now') }, { key: 'later', label: t('bc_later') }]} value={later ? 'later' : 'now'} onChange={(v) => setLater(v === 'later')} />
                {later && <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} style={{ ...field, width: 220 }} />}
                <span style={{ fontSize: 12, color: C.hint }}>{t('bc_quiet')}</span>
              </div></div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 12, borderTop: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: note ? C.ink2 : C.hint, fontWeight: note ? 700 : 400 }}>{note || t('bc_limit')}</span>
              <span style={{ flex: 1 }} />
              <button type="button" style={btn('line', 40)} disabled={!text.trim()} onClick={test}>{t('bc_test')}</button>
              <button type="button" style={{ ...btn('green', 40), opacity: text.trim() && pv?.will_get ? 1 : 0.5 }} disabled={busy || !text.trim() || !pv?.will_get} onClick={submit}>
                {busy ? '…' : t(later ? 'bc_plan' : 'bc_send', { n: pv?.will_get ?? 0 })}</button>
            </div>
          </div>
        </Card>
        <div style={{ width: 340, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 8, position: 'sticky', top: 80 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: C.hint, textTransform: 'uppercase' }}>{t('bc_preview')}</span>
          <div style={{ borderRadius: 28, border: '8px solid #1C1D21', overflow: 'hidden', background: '#0E1621', minHeight: 520, display: 'flex', flexDirection: 'column' }}>
            <div style={{ height: 52, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 10, background: '#17212B', color: '#F5F5F5' }}><b>CTime</b></div>
            <div style={{ padding: '14px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {photoUrl && <img src={photoUrl} alt="" style={{ width: 300, maxHeight: 200, objectFit: 'cover', borderRadius: '14px 14px 4px 4px' }} />}
              <div style={{ maxWidth: 300, padding: '8px 11px', borderRadius: 14, background: '#182533', color: '#F5F5F5', fontSize: 14, lineHeight: 1.42 }}
                dangerouslySetInnerHTML={{ __html: `<b>${esc(me.business?.kind === 'team' ? me.business.name : me.name)}</b><br>${bodyHtml}` }} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, maxWidth: 300 }}>
                {(showTomorrow ? sessionsHtml.map((x) => x.btn) : [`✅ ${t('bc_btn_book')}`]).map((b, i, arr) => (
                  <span key={b} style={{ gridColumn: arr.length === 1 || (i === arr.length - 1 && arr.length % 2 === 1) ? 'span 2' : undefined, height: 36, borderRadius: 10, background: '#2E7D4F', color: '#F5F5F5', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', whiteSpace: 'nowrap', padding: '0 6px' }}>{b}</span>
                ))}
                <span style={{ gridColumn: 'span 2', height: 36, borderRadius: 10, background: '#2B5278', color: '#F5F5F5', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>🔕 {t('bc_btn_off').split(' — ')[0]}</span>
              </div>
            </div>
          </div>
          <span style={{ fontSize: 12, color: C.hint, lineHeight: 1.45 }}>{t('bc_preview_hint')}</span>
        </div>
      </Body>
    </>
  );
};

// ---------------- История ----------------

export const BroadcastsSection: React.FC<{ me: CurrentMaster; classFirst: boolean }> = ({ me, classFirst }) => {
  const { t, lang } = useT();
  const [data, setData] = useState<{ items: Item[]; count_30d: number; booked_30d: number } | null>(null);
  const [open, setOpen] = useState<Item | null>(null);
  const [composing, setComposing] = useState(false);
  const load = useCallback(() => { call<{ items: Item[]; count_30d: number; booked_30d: number }>('broadcasts/').then(setData).catch(() => setData({ items: [], count_30d: 0, booked_30d: 0 })); }, []);
  useEffect(load, [load]);
  if (composing) return <Composer me={me} classFirst={classFirst} onBack={() => setComposing(false)} onDone={() => { setComposing(false); load(); }} />;

  const when = (iso: string) => new Date(iso).toLocaleString(localeOf(lang), { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const ST: Record<Item['status'], 'blue' | 'orange' | 'green' | 'grey'> = { scheduled: 'blue', sending: 'orange', sent: 'green', canceled: 'grey' };
  const title = (b: Item) => `${KIND_ICON[b.kind]} ${b.kind === 'custom' || b.kind === 'promo' || b.kind === 'pause' ? (b.text.split('\n')[0].replace('{имя},', '').trim().slice(0, 40) || t(`bc_k_${b.kind}` as any)) : t(`bc_k_${b.kind}` as any).slice(2)}`;
  const who = (b: Item) => (b.audience === 'group' ? `${t('bc_a_group')}: ${b.group}` : t(`bc_a_${b.audience}` as any));
  const cancel = async (b: Item) => {
    if (!window.confirm(t('bc_cancel_q'))) return;
    try { await call(`broadcasts/${b.id}/cancel/`, 'POST', {}); setOpen(null); load(); } catch (e: any) { alert(e?.message || t('err')); }
  };

  return (
    <>
      <TopBar title={t('broadcasts')} sub={data ? t('bc_sub', { n: data.count_30d, b: data.booked_30d }) : ''}>
        <button type="button" style={btn('green', 38)} onClick={() => setComposing(true)}>{t('bc_new')}</button>
      </TopBar>
      <Body>
        <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
          {!data ? <Empty text={t('loading')} /> : !data.items.length ? <Empty text={t('bc_empty')} /> : (
            <Table cols={[t('bc_c_name'), t('bc_c_who'), t('bc_c_when'), '', t('bc_c_sent'), t('bc_c_delivered'), t('bc_c_clicked'), t('bc_c_booked')]}
              widths={['minmax(180px, 1.8fr)', 'minmax(0, 1.1fr)', '130px', '120px', '80px', '90px', '70px', '80px']}
              rows={data.items} rowKey={(b) => b.id} selected={open?.id ?? null} onRow={setOpen} rowHeight={56}
              render={(b) => [<b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title(b)}</b>,
                <span style={{ color: C.hint }}>{who(b)}</span>, <span style={{ color: C.hint }}>{when(b.sent_at || b.scheduled_at)}</span>,
                <Badge kind={ST[b.status]}>{t(`bc_s_${b.status}` as any)}</Badge>,
                <b>{b.status === 'sent' ? b.sent : '—'}</b>, b.status === 'sent' ? String(b.delivered) : '—', b.status === 'sent' ? String(b.clicked) : '—',
                <b style={{ color: C.ink2 }}>{b.status === 'sent' ? b.booked : '—'}</b>]} />
          )}
        </Card>
        {open && (
          <SidePanel width={380}>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center' }}><b style={{ fontSize: 18 }}>{title(open)}</b><CloseX onClick={() => setOpen(null)} label={t('close')} /></div>
              <span style={{ fontSize: 13, color: C.hint }}>{when(open.sent_at || open.scheduled_at)} · {who(open)}</span>
              {open.status === 'sent' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {[[t('bc_c_delivered'), `${open.delivered} / ${open.sent}`, C.page, C.ink], [t('bc_c_clicked'), String(open.clicked), C.page, C.ink],
                    [t('bc_c_booked'), String(open.booked), C.soft, C.ink2], [t('bc_d_opted'), String(open.opted_out), C.redSoft, C.red]].map(([a, b, bg, fg]) => (
                    <div key={a} style={{ padding: 12, borderRadius: 12, background: bg, display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: 12, color: C.hint }}>{a}</span><b style={{ fontSize: 22, color: fg }}>{b}</b>
                    </div>
                  ))}
                </div>
              )}
              {open.booked_names.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><b style={{ fontSize: 14 }}>{t('bc_d_who')}</b>
                  {open.booked_names.map((n) => <span key={n} style={{ fontSize: 13 }}>✓ {n}</span>)}</div>
              )}
              {open.status === 'sent' && open.sent > open.delivered && <span style={{ fontSize: 12, color: C.hint }}>{t('bc_d_failed', { n: open.sent - open.delivered })}</span>}
              <div style={{ padding: 12, borderRadius: 12, background: C.page, fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{open.text}</div>
              {open.status === 'scheduled' && <button type="button" style={btn('red', 38)} onClick={() => cancel(open)}>{t('bc_cancel')}</button>}
            </div>
          </SidePanel>
        )}
      </Body>
    </>
  );
};

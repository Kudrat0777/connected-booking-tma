// «Настройки» веб-кабинета: профиль с превью, график работы и выходные, салон, аккаунт и входы.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  API_BASE, CurrentMaster, GeoHit, MasterSchedule, MyBusiness, PortfolioItem, ScheduleDay, addTimeOff, deletePortfolioPhoto,
  deleteTimeOff, fetchMyBusiness, fetchPortfolio, fetchSchedule, geoSearch, makePortfolioCover, saveSchedule, setShortName,
  updateMasterProfile, updateMyBusiness, uploadMasterAvatar, uploadPortfolioPhoto, uploadBusinessLogo, removeBusinessLogo,
} from '../helpers/api';
import { CITIES, cityLabel } from '../helpers/cities';
import { MASTER_BOT_USERNAME, masterShortLink } from '../helpers/links';
import { PROFESSIONS, professionLabel } from '../helpers/professions';
import { useLanguage } from '../helpers/LanguageContext';
import { C, addDays, btn, isoDay, localeOf } from './ui';
import { Avatar, Badge, Body, Card, Seg, Toggle, TopBar, field, fieldLabel, useT } from './kit';

type Tab = 'profile' | 'hours' | 'salon' | 'account';
const PORTFOLIO_MAX = 10;
const textarea: React.CSSProperties = { ...field, height: 'auto', padding: '10px 12px', resize: 'vertical', lineHeight: 1.5 };
const media = (u: string) => (!u ? '' : /^https?:/.test(u) ? u : u.startsWith('/') ? u : `/${u}`);

const Label: React.FC<{ text: string; children: React.ReactNode; style?: React.CSSProperties; hint?: string }> = ({ text, children, style, hint }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, ...style }}>
    <span style={fieldLabel}>{text}</span>{children}{hint && <span style={{ fontSize: 12, color: C.hint }}>{hint}</span>}
  </label>
);

/** Файлы, брошенные мышью на блок */
function useDrop(onFiles: (f: File[]) => void) {
  const [over, setOver] = useState(false);
  return {
    over,
    props: {
      onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); },
      onDragLeave: () => setOver(false),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault(); setOver(false);
        const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
        if (files.length) onFiles(files);
      },
    },
  };
}

// ---------------- Профиль ----------------

type Form = { name: string; profession: string; phone: string; experience_years: number; city: string; bio: string;
  address: string; address_note: string; latitude: number | null; longitude: number | null };
const formOf = (m: CurrentMaster): Form => ({
  name: m.name || '', profession: m.profession || 'other', phone: m.phone || '', experience_years: m.experience_years || 0,
  city: m.city || '', bio: m.bio || '', address: m.address || '', address_note: m.address_note || '',
  latitude: m.latitude ?? null, longitude: m.longitude ?? null,
});

const ProfileTab: React.FC<{ me: CurrentMaster; onSaved: () => void }> = ({ me, onSaved }) => {
  const { t, lang, tg } = useT();
  const [form, setForm] = useState<Form>(formOf(me));
  const [saved, setSaved] = useState<Form>(formOf(me));
  const [avatar, setAvatar] = useState(me.avatar_url || '');
  const [photos, setPhotos] = useState<PortfolioItem[] | null>(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<GeoHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const avatarInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));

  const loadPhotos = useCallback(() => { fetchPortfolio(me.id).then(setPhotos).catch(() => setPhotos([])); }, [me.id]);
  useEffect(loadPhotos, [loadPhotos]);

  const save = async () => {
    if (!form.name.trim()) return;
    setBusy(true);
    try {
      await updateMasterProfile(me.telegram_id, { ...form, name: form.name.trim(), bio: form.bio.trim() });
      setSaved(form); setNote(t('st_saved')); onSaved();
      window.setTimeout(() => setNote(''), 2000);
    } catch { alert(t('err')); } finally { setBusy(false); }
  };
  const putAvatar = async (f: File) => {
    try { setAvatar((await uploadMasterAvatar(me.telegram_id, f)).avatar_url); onSaved(); } catch { alert(t('st_upload_err')); }
  };
  const addPhotos = async (files: File[]) => {
    const room = PORTFOLIO_MAX - (photos?.length ?? 0);
    for (const f of files.slice(0, Math.max(0, room))) {
      try { await uploadPortfolioPhoto(me.telegram_id, f); } catch { alert(t('st_upload_err')); break; }
    }
    loadPhotos();
  };
  const avatarDrop = useDrop((f) => putAvatar(f[0]));
  const photoDrop = useDrop(addPhotos);
  const find = async () => { if (q.trim().length > 2) setHits((await geoSearch(q, lang)).slice(0, 5)); };

  const map = form.latitude != null && form.longitude != null
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${form.longitude - 0.004},${form.latitude - 0.0025},${form.longitude + 0.004},${form.latitude + 0.0025}&layer=mapnik&marker=${form.latitude},${form.longitude}`
    : '';
  const prof = professionLabel(tg, { profession: form.profession });
  const cover = photos?.[0]?.image_url;

  return (
    <>
      <Card style={{ flex: 1, minWidth: 0 }}>
        <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div {...avatarDrop.props} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 6, borderRadius: 14, outline: avatarDrop.over ? `2px dashed ${C.green}` : 'none' }}>
            <Avatar name={form.name || '?'} size={76} url={media(avatar)} />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: 16 }}>{t('st_photo')}</b>
              <button type="button" style={{ ...btn('line', 32), alignSelf: 'flex-start' }} onClick={() => avatarInput.current?.click()}>{t('st_photo_change')}</button>
              <span style={{ fontSize: 12, color: C.hint }}>{t('st_photo_hint')}</span>
            </span>
            <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) putAvatar(f); e.target.value = ''; }} />
          </div>
          <div style={{ display: 'flex', gap: 14 }}>
            <Label text={t('st_name')} style={{ flex: 3 }}><input value={form.name} onChange={(e) => set({ name: e.target.value })} style={field} /></Label>
            <Label text={t('st_profession')} style={{ flex: 2 }}>
              <select value={form.profession} onChange={(e) => set({ profession: e.target.value })} style={field}>
                {PROFESSIONS.map((p) => <option key={p} value={p}>{professionLabel(tg, { profession: p })}</option>)}
              </select></Label>
          </div>
          <div style={{ display: 'flex', gap: 14 }}>
            <Label text={t('st_phone')} style={{ flex: 2 }}><input value={form.phone} onChange={(e) => set({ phone: e.target.value })} style={field} /></Label>
            <Label text={t('st_exp')} style={{ flex: 1 }}><input type="number" min={0} max={60} value={form.experience_years} onChange={(e) => set({ experience_years: Math.max(0, Number(e.target.value) || 0) })} style={field} /></Label>
            <Label text={t('st_city')} style={{ flex: 2 }}>
              <select value={form.city} onChange={(e) => set({ city: e.target.value })} style={field}>
                {!CITIES.some((c) => c.ru === form.city) && <option value={form.city}>{form.city || '—'}</option>}
                {CITIES.map((c) => <option key={c.ru} value={c.ru}>{c[lang as 'ru' | 'uz' | 'en'] || c.ru}</option>)}
              </select></Label>
          </div>
          <Label text={t('st_about')} hint={`${form.bio.length} / 1000`}>
            <textarea rows={4} maxLength={1000} value={form.bio} placeholder={t('st_about_ph')} onChange={(e) => set({ bio: e.target.value })} style={textarea} /></Label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={fieldLabel}>{t('st_place')}</span>
            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ width: 240, height: 150, flex: '0 0 auto', borderRadius: 12, overflow: 'hidden', border: `1px solid ${C.line}`, background: C.page, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: 12, color: C.hint, padding: map ? 0 : 12, boxSizing: 'border-box' }}>
                {map ? <iframe title="map" src={map} style={{ width: '100%', height: '100%', border: 0 }} loading="lazy" /> : t('st_no_point')}
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <Label text={t('st_address')}><input value={form.address} onChange={(e) => set({ address: e.target.value })} style={field} /></Label>
                <Label text={t('st_note')}><input value={form.address_note} placeholder={t('st_note_ph')} onChange={(e) => set({ address_note: e.target.value })} style={field} /></Label>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={q} placeholder={t('st_find_ph')} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') find(); }} style={{ ...field, flex: 1 }} />
              <button type="button" style={btn('line', 42)} onClick={find}>{t('st_find')}</button>
            </div>
            {hits.length > 0 && (
              <div style={{ borderRadius: 12, border: `1px solid ${C.line}`, overflow: 'hidden' }}>
                {hits.map((h) => (
                  <button key={`${h.lat}${h.lon}`} type="button" onClick={() => { set({ latitude: h.lat, longitude: h.lon, address: h.address }); setHits([]); setQ(''); }}
                    style={{ width: '100%', padding: '9px 12px', border: 'none', borderBottom: `1px solid ${C.line}`, background: C.bg, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>
                    <b>{h.address}</b><br /><span style={{ color: C.hint }}>{h.full}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div {...photoDrop.props} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 6, borderRadius: 14, outline: photoDrop.over ? `2px dashed ${C.green}` : 'none' }}>
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}><b style={{ fontSize: 13 }}>{t('st_photos')}</b>
              <span style={{ fontSize: 12, color: C.hint }}>{t('st_photos_hint', { n: photos?.length ?? 0, max: PORTFOLIO_MAX })}</span></span>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {(photos || []).map((p, i) => (
                <div key={p.id} style={{ width: 112, height: 112, borderRadius: 14, overflow: 'hidden', position: 'relative', background: C.page }}>
                  <img src={media(p.image_url)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  {i === 0 ? <span style={{ position: 'absolute', left: 6, bottom: 6 }}><Badge kind="green">{t('st_cover')}</Badge></span>
                    : <button type="button" onClick={() => makePortfolioCover(p.id).then(loadPhotos).catch(() => alert(t('err')))} style={{ position: 'absolute', left: 6, bottom: 6, border: 'none', borderRadius: 6, background: 'rgba(0,0,0,.55)', color: '#fff', fontSize: 11, padding: '3px 6px', cursor: 'pointer', fontFamily: 'inherit' }}>{t('st_make_cover')}</button>}
                  <button type="button" aria-label="×" onClick={() => { if (window.confirm(t('st_delete_photo'))) deletePortfolioPhoto(p.id).then(loadPhotos).catch(() => alert(t('err'))); }}
                    style={{ position: 'absolute', right: 6, top: 6, width: 24, height: 24, borderRadius: 12, border: 'none', background: 'rgba(0,0,0,.55)', color: '#fff', cursor: 'pointer' }}>×</button>
                </div>
              ))}
              {(photos?.length ?? 0) < PORTFOLIO_MAX && (
                <button type="button" onClick={() => photoInput.current?.click()} style={{ width: 112, height: 112, borderRadius: 14, border: '1.5px dashed #C9CBD0', background: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, color: C.ink2, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                  {t('st_add_photo')}<span style={{ fontSize: 11, color: C.hint, fontWeight: 500 }}>{t('st_drop')}</span>
                </button>
              )}
              <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos([...(e.target.files || [])]); e.target.value = ''; }} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 10, borderTop: `1px solid ${C.line}` }}>
            <span style={{ fontSize: 13, color: note ? C.ink2 : C.hint, fontWeight: note ? 700 : 400 }}>{note || t('st_saved_hint')}</span>
            <span style={{ flex: 1 }} />
            <button type="button" style={btn('line', 40)} disabled={!dirty} onClick={() => setForm(saved)}>{t('st_revert')}</button>
            <button type="button" style={{ ...btn('green', 40), opacity: dirty ? 1 : 0.5 }} disabled={!dirty || busy || !form.name.trim()} onClick={save}>{busy ? '…' : t('save')}</button>
          </div>
        </div>
      </Card>
      <div style={{ width: 320, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 8, position: 'sticky', top: 80 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: C.hint, textTransform: 'uppercase' }}>{t('st_preview')}</span>
        <div style={{ borderRadius: 28, border: '8px solid #1C1D21', overflow: 'hidden', background: C.page, height: 640, display: 'flex', flexDirection: 'column' }}>
          <div style={{ height: 140, flex: '0 0 auto', background: cover ? `center/cover url(${media(cover)})` : 'linear-gradient(135deg,#D9F2E3,#9ED8B4)', position: 'relative' }}>
            <span style={{ position: 'absolute', left: 16, bottom: -30, border: `4px solid ${C.page}`, borderRadius: 40 }}><Avatar name={form.name || '?'} size={64} url={media(avatar)} /></span>
          </div>
          <div style={{ padding: '38px 16px 0', display: 'flex', flexDirection: 'column', gap: 6, overflow: 'hidden' }}>
            <b style={{ fontSize: 20 }}>{form.name || '—'}</b>
            <span style={{ fontSize: 13, color: C.hint }}>{[prof, form.experience_years ? `${form.experience_years}+` : '', cityLabel(form.city, lang as 'ru')].filter(Boolean).join(' · ')}</span>
            {form.bio && <span style={{ fontSize: 13, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{form.bio}</span>}
            {form.address && (
              <div style={{ marginTop: 8, padding: 12, borderRadius: 14, background: '#fff', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <b>📍 {form.address}</b>{form.address_note && <span style={{ color: C.hint }}>{form.address_note}</span>}
              </div>
            )}
            {(photos?.length ?? 0) > 1 && (
              <div style={{ marginTop: 6, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                {(photos || []).slice(1, 4).map((p) => <img key={p.id} src={media(p.image_url)} alt="" style={{ width: '100%', height: 74, objectFit: 'cover', borderRadius: 8 }} />)}
              </div>
            )}
            <div style={{ marginTop: 10, height: 46, borderRadius: 12, background: C.green, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{t('st_book')}</div>
          </div>
        </div>
        <span style={{ fontSize: 12, color: C.hint }}>{masterShortLink(me).replace(/^https?:\/\//, '')} · <a href={masterShortLink(me)} target="_blank" rel="noreferrer" style={{ color: C.ink2, fontWeight: 700 }}>{t('st_open_page')}</a></span>
      </div>
    </>
  );
};

// ---------------- График работы ----------------

const STEPS = [10, 15, 20, 30, 45, 60, 90, 120];
const HORIZONS = [7, 14, 21, 30, 45, 60, 90];
const LEADS = [0, 15, 30, 60, 120, 180, 360, 720, 1440];

const HoursTab: React.FC<{ classFirst: boolean; onGroups: () => void }> = ({ classFirst, onGroups }) => {
  const { t, lang } = useT();
  const [s, setS] = useState<MasterSchedule | null>(null);
  const [days, setDays] = useState<ScheduleDay[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [off, setOff] = useState<{ from: string; to: string; note: string } | null>(null);
  const [clash, setClash] = useState<number | null>(null);
  const load = useCallback(() => { fetchSchedule().then((x) => { setS(x); setDays(x.days); }).catch(() => setS(null)); }, []);
  useEffect(load, [load]);
  useEffect(() => {
    if (!off || !off.from || !off.to || off.from > off.to) { setClash(null); return undefined; }
    const id = window.setTimeout(() => {
      fetch(`${API_BASE}/masters/time_off/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ start_date: off.from, end_date: off.to, dry_run: true }) })
        .then((r) => r.json()).then((d) => setClash(d.clashing_bookings ?? null)).catch(() => setClash(null));
    }, 250);
    return () => window.clearTimeout(id);
  }, [off?.from, off?.to]); // eslint-disable-line react-hooks/exhaustive-deps

  if (classFirst) {
    return (
      <Card style={{ flex: 1, maxWidth: 640 }}>
        <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14, lineHeight: 1.5 }}>
          <b style={{ fontSize: 16 }}>{t('st_hours')}</b><span style={{ color: C.hint }}>{t('st_classes_hours')}</span>
          <button type="button" style={{ ...btn('green', 40), alignSelf: 'flex-start' }} onClick={onGroups}>{t('st_go_groups')}</button>
        </div>
      </Card>
    );
  }
  if (!s) return <Card style={{ flex: 1 }}><div style={{ padding: 40, textAlign: 'center', color: C.hint }}>{t('loading')}</div></Card>;
  const setDay = (wd: number, p: Partial<ScheduleDay>) => setDays((xs) => xs.map((d) => (d.weekday === wd ? { ...d, ...p } : d)));
  const save = async (extra: Partial<MasterSchedule> = {}) => {
    setBusy(true);
    try {
      const x = await saveSchedule({ slot_step: s.slot_step, booking_horizon_days: s.booking_horizon_days, min_lead_minutes: s.min_lead_minutes, days, ...extra });
      setS(x); setDays(x.days); setNote(t('st_saved')); window.setTimeout(() => setNote(''), 2000);
    } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };
  const tbox: React.CSSProperties = { ...field, width: 96, height: 36, padding: '0 8px' };
  const dur = (m: number) => (m === 0 ? '0' : m % 60 === 0 ? t('st_hours_n', { n: m / 60 }) : t('st_min_n', { n: m }));
  const date = (iso: string) => new Date(`${iso}T12:00:00+05:00`).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short' });

  return (
    <>
      <Card style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
        <div style={{ padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <b style={{ fontSize: 16 }}>{t('st_hours_title')}</b><span style={{ fontSize: 13, color: C.hint }}>{t('st_hours_hint')}</span>
          <button type="button" onClick={() => { const mon = days[0]; setDays((xs) => xs.map((d) => ({ ...mon, weekday: d.weekday }))); }}
            style={{ marginLeft: 'auto', border: 'none', background: 'none', color: C.ink2, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{t('st_copy_mon')}</button>
        </div>
        {days.map((d) => (
          <div key={d.weekday} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '0 18px', borderTop: '1px solid #F0F1F3', fontSize: 14, flexWrap: 'wrap' }}>
            <b style={{ width: 30 }}>{t(`wd${d.weekday}` as any)}</b>
            <Toggle on={d.is_working} label={t(`wdl${d.weekday}` as any)} onChange={(v) => setDay(d.weekday, { is_working: v, start: d.start || '10:00', end: d.end || '19:00' })} />
            {d.is_working ? (
              <>
                <input type="time" value={d.start} onChange={(e) => setDay(d.weekday, { start: e.target.value })} style={tbox} />
                <span style={{ color: C.hint }}>—</span>
                <input type="time" value={d.end} onChange={(e) => setDay(d.weekday, { end: e.target.value })} style={tbox} />
                {d.break_start ? (
                  <span style={{ marginLeft: 10, display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>☕ {t('st_break')}
                    <input type="time" value={d.break_start} onChange={(e) => setDay(d.weekday, { break_start: e.target.value })} style={{ ...tbox, width: 90 }} />–
                    <input type="time" value={d.break_end} onChange={(e) => setDay(d.weekday, { break_end: e.target.value })} style={{ ...tbox, width: 90 }} />
                    <button type="button" aria-label="×" onClick={() => setDay(d.weekday, { break_start: '', break_end: '' })} style={{ border: 'none', background: 'none', color: C.hint, cursor: 'pointer', fontSize: 16 }}>×</button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setDay(d.weekday, { break_start: '13:00', break_end: '14:00' })} style={{ marginLeft: 10, border: 'none', background: 'none', color: C.ink2, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{t('st_add_break')}</button>
                )}
              </>
            ) : <span style={{ color: C.hint }}>{t('st_day_off')}</span>}
          </div>
        ))}
        <div style={{ padding: '14px 18px', display: 'flex', gap: 16, alignItems: 'flex-end', borderTop: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
          <Label text={t('st_step')}><select value={s.slot_step} onChange={(e) => setS({ ...s, slot_step: Number(e.target.value) })} style={{ ...field, width: 150 }}>
            {STEPS.map((m) => <option key={m} value={m}>{dur(m)}</option>)}</select></Label>
          <Label text={t('st_horizon')}><select value={s.booking_horizon_days} onChange={(e) => setS({ ...s, booking_horizon_days: Number(e.target.value) })} style={{ ...field, width: 170 }}>
            {[...new Set([...HORIZONS, s.booking_horizon_days])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{t('st_days_n', { n })}</option>)}</select></Label>
          <Label text={t('st_lead')}><select value={s.min_lead_minutes} onChange={(e) => setS({ ...s, min_lead_minutes: Number(e.target.value) })} style={{ ...field, width: 150 }}>
            {[...new Set([...LEADS, s.min_lead_minutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{dur(m)}</option>)}</select></Label>
          <span style={{ flex: 1 }} />
          {note && <span style={{ fontSize: 13, color: C.ink2, fontWeight: 700 }}>{note}</span>}
          <button type="button" style={btn('green', 40)} disabled={busy} onClick={() => save()}>{busy ? '…' : t('save')}</button>
        </div>
      </Card>
      <Card style={{ width: 380, flex: '0 0 auto' }}>
        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center' }}><b style={{ fontSize: 16 }}>{t('st_off_title')}</b>
            {!off && <button type="button" style={{ ...btn('line', 30), marginLeft: 'auto', fontSize: 13 }} onClick={() => setOff({ from: isoDay(new Date()), to: addDays(isoDay(new Date()), 1), note: '' })}>{t('st_off_add')}</button>}</div>
          <span style={{ fontSize: 12, color: C.hint }}>{t('st_off_hint')}</span>
          {s.time_off.map((x) => (
            <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, background: C.page, fontSize: 13 }}>
              🏖<span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><b>{x.start_date === x.end_date ? date(x.start_date) : `${date(x.start_date)} – ${date(x.end_date)}`}</b>
                {x.note && <span style={{ color: C.hint }}>{x.note}</span>}</span>
              <button type="button" onClick={() => deleteTimeOff(x.id).then(load).catch(() => alert(t('err')))} style={{ border: 'none', background: 'none', color: C.red, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{t('sv_delete')}</button>
            </div>
          ))}
          {off && (
            <div style={{ padding: 12, borderRadius: 12, border: `1.5px solid ${C.green}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <Label text={t('st_from')} style={{ flex: 1 }}><input type="date" value={off.from} onChange={(e) => setOff({ ...off, from: e.target.value, to: e.target.value > off.to ? e.target.value : off.to })} style={field} /></Label>
                <Label text={t('st_to')} style={{ flex: 1 }}><input type="date" value={off.to} min={off.from} onChange={(e) => setOff({ ...off, to: e.target.value })} style={field} /></Label>
              </div>
              <Label text={t('st_off_note')}><input value={off.note} onChange={(e) => setOff({ ...off, note: e.target.value })} style={field} /></Label>
              {clash != null && <span style={{ padding: '8px 10px', borderRadius: 8, fontSize: 12, background: clash ? C.warnSoft : C.page, color: clash ? '#8A4B00' : C.hint }}>{clash ? t('st_off_clash', { n: clash }) : t('st_off_none')}</span>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" style={btn('line', 34)} onClick={() => setOff(null)}>{t('sv_cancel')}</button>
                <button type="button" style={btn('green', 34)} onClick={() => addTimeOff({ start_date: off.from, end_date: off.to, note: off.note.trim() }).then((x) => { setS(x); setOff(null); }).catch((e: any) => alert(e?.message || t('err')))}>{t('save')}</button>
              </div>
            </div>
          )}
        </div>
      </Card>
    </>
  );
};

// ---------------- Салон ----------------

const LogoBlock: React.FC<{ b: MyBusiness; onChange: (url: string) => void }> = ({ b, onChange }) => {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { alert(t('st_logo_big')); return; }
    setBusy(true);
    try { onChange(await uploadBusinessLogo(f)); } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await removeBusinessLogo(); onChange(''); } catch (e: any) { alert(e?.message || t('err')); } finally { setBusy(false); }
  };
  return (
    <div style={{ display: 'flex', gap: 18, alignItems: 'center', paddingBottom: 18, borderBottom: `1px solid ${C.line}` }}>
      {b.logo_url
        ? <img src={b.logo_url} alt="" style={{ width: 96, height: 96, borderRadius: 26, objectFit: 'cover', flex: '0 0 auto', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' }} />
        : <span style={{ width: 96, height: 96, borderRadius: 26, flex: '0 0 auto', background: C.page, color: C.hint, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 800 }}>{(b.name || '?').trim().charAt(0).toUpperCase()}</span>}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <b style={{ fontSize: 16 }}>{t('st_logo')}</b>
        <span style={{ fontSize: 13, color: C.hint, lineHeight: 1.45 }}>{t('st_logo_hint')}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={btn('green', 38)} disabled={busy} onClick={() => input.current?.click()}>{busy ? '…' : t(b.logo_url ? 'st_logo_change' : 'st_logo_upload')}</button>
          {b.logo_url && <button type="button" style={btn('line', 38)} disabled={busy} onClick={remove}>{t('st_logo_remove')}</button>}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </div>
  );
};

const SalonTab: React.FC<{ onSaved: () => void }> = ({ onSaved }) => {
  const { t } = useT();
  const [b, setB] = useState<MyBusiness | null>(null);
  const [form, setForm] = useState({ name: '', description: '', phone: '', address: '' });
  const [note, setNote] = useState('');
  useEffect(() => { fetchMyBusiness().then((x) => { setB(x); setForm({ name: x.name, description: x.description || '', phone: x.phone || '', address: x.address || '' }); }).catch(() => undefined); }, []);
  if (!b) return <Card style={{ flex: 1 }}><div style={{ padding: 40, textAlign: 'center', color: C.hint }}>{t('loading')}</div></Card>;
  const save = async () => {
    try { setB(await updateMyBusiness(form)); setNote(t('st_saved')); window.setTimeout(() => setNote(''), 2000); } catch (e: any) { alert(e?.message || t('err')); }
  };
  return (
    <Card style={{ flex: 1, maxWidth: 760 }}>
      <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <LogoBlock b={b} onChange={(logo_url) => { setB({ ...b, logo_url }); onSaved(); }} />
        <Label text={t('st_salon_name')}><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={field} /></Label>
        <Label text={t('st_salon_about')}><textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} style={textarea} /></Label>
        <div style={{ display: 'flex', gap: 14 }}>
          <Label text={t('st_salon_phone')} style={{ flex: 1 }}><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={field} /></Label>
          <Label text={t('st_address')} style={{ flex: 2 }}><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} style={field} /></Label>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {note && <span style={{ fontSize: 13, color: C.ink2, fontWeight: 700 }}>{note}</span>}
          <span style={{ flex: 1 }} /><button type="button" style={btn('green', 40)} disabled={!form.name.trim()} onClick={save}>{t('save')}</button>
        </div>
      </div>
    </Card>
  );
};

// ---------------- Аккаунт и входы ----------------

type WebSession = { id: number; device: string; last_seen: string; current: boolean };

const AccountTab: React.FC<{ me: CurrentMaster; onSaved: () => void }> = ({ me, onSaved }) => {
  const { t, lang } = useT();
  const { setLang } = useLanguage();
  const [short, setShort] = useState(me.short_name || me.slug || '');
  const [shortNote, setShortNote] = useState('');
  const [list, setList] = useState<WebSession[] | null>(null);
  const load = useCallback(() => { fetch(`${API_BASE}/web/sessions/`).then((r) => r.json()).then(setList).catch(() => setList([])); }, []);
  useEffect(load, [load]);
  const changeLang = (l: 'ru' | 'uz' | 'en') => { setLang(l); updateMasterProfile(me.telegram_id, { language: l }).catch(() => undefined); };
  const saveShort = async () => {
    try { setShort(await setShortName(short.trim().toLowerCase())); setShortNote(`✓ ${t('st_saved')}`); onSaved(); } catch (e: any) { setShortNote(e?.message || t('err')); }
  };
  const revoke = async (id: number) => {
    if (id === 0 && !window.confirm(t('st_logout_q'))) return;
    await fetch(`${API_BASE}/web/sessions/${id}/revoke/`, { method: 'POST' }).catch(() => null);
    load();
  };
  const when = (iso: string) => new Date(iso).toLocaleString(localeOf(lang), { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div style={{ flex: 1, minWidth: 0, maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card><div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}><b style={{ fontSize: 16 }}>{t('st_lang')}</b>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <Seg items={[{ key: 'ru', label: 'Русский' }, { key: 'uz', label: 'Oʻzbekcha' }, { key: 'en', label: 'English' }]} value={lang as 'ru'} onChange={changeLang} />
          <span style={{ fontSize: 13, color: C.hint }}>{t('st_lang_hint')}</span></div></div></Card>
      <Card><div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}><b style={{ fontSize: 16 }}>{t('st_short')}</b>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 15, color: C.hint }}>{window.location.host}/</span>
          <input value={short} onChange={(e) => { setShort(e.target.value.replace(/[^a-zA-Z0-9-]/g, '')); setShortNote(''); }} style={{ ...field, width: 220 }} />
          <button type="button" style={btn('green', 40)} disabled={!short.trim() || short === (me.short_name || me.slug)} onClick={saveShort}>{t('save')}</button>
          {shortNote && <span style={{ fontSize: 13, color: shortNote.startsWith('✓') ? C.ink2 : C.red }}>{shortNote}</span>}
        </div>
        <span style={{ fontSize: 12, color: C.hint }}>{t('st_short_hint')}</span></div></Card>
      <Card><div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center' }}><b style={{ fontSize: 16 }}>{t('st_sessions')}</b>
          {(list || []).some((s) => !s.current) && <button type="button" style={{ ...btn('red', 34), marginLeft: 'auto' }} onClick={() => revoke(0)}>{t('st_logout_others')}</button>}</div>
        <span style={{ fontSize: 12, color: C.hint, marginBottom: 6 }}>{t('st_sessions_hint', { bot: MASTER_BOT_USERNAME })}</span>
        {(list || []).map((s) => (
          <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: '1px solid #F0F1F3', fontSize: 14 }}>
            🖥<span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><b>{s.device || '—'} {s.current && <Badge kind="green">{t('st_this')}</Badge>}</b>
              <span style={{ fontSize: 12, color: C.hint }}>{t('st_last_seen', { d: when(s.last_seen) })}</span></span>
            {!s.current && <button type="button" onClick={() => revoke(s.id)} style={{ border: 'none', background: 'none', color: C.red, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{t('st_logout_one')}</button>}
          </div>
        ))}
      </div></Card>
      <Card><div style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 14, fontSize: 14 }}>🤖
        <span style={{ flex: 1 }}><b>{t('st_bot')}</b><br /><span style={{ fontSize: 12, color: C.hint }}>{t('st_bot_hint', { bot: MASTER_BOT_USERNAME })}</span></span>
        <a href={`https://t.me/${MASTER_BOT_USERNAME}`} target="_blank" rel="noreferrer" style={{ ...btn('line', 38), textDecoration: 'none', background: '#2AABEE', color: '#fff', border: 'none' }}>{t('st_open_bot')}</a>
      </div></Card>
    </div>
  );
};

// ---------------- Раздел ----------------

export const SettingsSection: React.FC<{ me: CurrentMaster; team: boolean; classFirst: boolean; onSaved: () => void; onGroups: () => void }> = ({ me, team, classFirst, onSaved, onGroups }) => {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>('profile');
  const tabs = useMemo(() => (['profile', 'hours', ...(team ? ['salon'] : []), 'account'] as Tab[]), [team]);
  const title: Record<Tab, string> = { profile: t('st_profile'), hours: t('st_hours'), salon: t('st_salon'), account: t('st_account') };
  return (
    <>
      <TopBar title={t('settings')} sub={t('settings_sub')} />
      <Body>
        <div style={{ width: 210, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 4, position: 'sticky', top: 80 }}>
          {tabs.map((x) => (
            <button key={x} type="button" onClick={() => setTab(x)} style={{
              height: 40, padding: '0 14px', borderRadius: 10, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15,
              border: tab === x ? `1px solid ${C.line}` : '1px solid transparent', background: tab === x ? '#fff' : 'transparent',
              fontWeight: tab === x ? 700 : 500, color: tab === x ? C.ink : C.hint,
            }}>{title[x]}</button>
          ))}
        </div>
        {tab === 'profile' && <ProfileTab me={me} onSaved={onSaved} />}
        {tab === 'hours' && <HoursTab classFirst={classFirst} onGroups={onGroups} />}
        {tab === 'salon' && team && <SalonTab onSaved={onSaved} />}
        {tab === 'account' && <AccountTab me={me} onSaved={onSaved} />}
      </Body>
    </>
  );
};

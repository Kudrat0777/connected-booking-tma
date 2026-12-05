// Абонементы в Mini App: карточка «Мой абонемент» у ученика и выдача абонемента инструктором.
import React, { useEffect, useState } from 'react';

import { ClassPassRow, PassShop as Shop, PassTariff, buyPass, fetchMyPasses, fetchPassShop, fetchTariffs, issuePass, openInvoice, saveTariff } from '../helpers/classes';
import { useLanguage } from '../helpers/LanguageContext';
import { fill } from '../helpers/translationsBusiness';
import { tell } from './ClassSchedule';
import { Chip, PrimaryButton, Sheet, card, inputStyle, localeFor, money } from './ui';

const hint: React.CSSProperties = { fontSize: 13, color: 'var(--tg-theme-hint-color)', lineHeight: 1.4 };
const date = (iso: string, lang: string) => new Date(`${iso}T12:00:00+05:00`).toLocaleDateString(localeFor(lang), { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'long' });

/** Ученик: активные абонементы с остатком, сроком и историей списаний */
export const MyPasses: React.FC = () => {
  const { t, lang } = useLanguage();
  const [items, setItems] = useState<ClassPassRow[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [all, setAll] = useState<ClassPassRow[]>([]);
  const load = () => fetchMyPasses().then((l) => { setAll(l); setItems(l.filter((p) => p.status === 'active')); }).catch(() => setItems([]));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Продлить: у кого абонемент кончился или осталось одно занятие (по каждому инструктору — один раз)
  const renew = [...new Set(all.filter((p) => p.status === 'done' || (p.classes != null && (p.left ?? 0) <= 1)).map((p) => p.master_id as number))]
    .filter((id) => !items.some((p) => p.master_id === id && (p.classes == null || (p.left ?? 0) > 1)));
  if (!items.length && !renew.length) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
      {items.map((p) => (
        <div key={p.id}>
          <button type="button" onClick={() => setOpen(open === p.id ? null : p.id)} style={{
            width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer', fontFamily: 'inherit', padding: 18, borderRadius: 22,
            background: 'linear-gradient(150deg, #1D7A46, #50C878)', color: '#fff', display: 'flex', flexDirection: 'column', gap: 10,
          }}>
            <span style={{ fontSize: 13, opacity: 0.9 }}>🎟 {t('pp_my')} · {p.master_name}</span>
            <b style={{ fontSize: 20 }}>{p.name}</b>
            {p.classes == null ? <b style={{ fontSize: 34, lineHeight: 1 }}>{t('pp_unlimited')}</b> : (
              <>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <b style={{ fontSize: 44, lineHeight: 1 }}>{p.left}</b><span style={{ fontSize: 16, opacity: 0.9 }}>{fill(t('pp_left'), { n: p.classes })}</span>
                </span>
                <span style={{ display: 'flex', gap: 4 }}>
                  {Array.from({ length: Math.min(p.classes, 30) }, (_, i) => (
                    <span key={i} style={{ flex: 1, height: 8, borderRadius: 4, background: i < (p.left ?? 0) ? '#fff' : 'rgba(255,255,255,.3)' }} />
                  ))}
                </span>
              </>
            )}
            <span style={{ fontSize: 13, opacity: 0.9 }}>{fill(t('pp_until'), { d: date(p.ends_on, lang) })} · {p.groups?.length ? p.groups.join(', ') : t('pp_groups_all')}</span>
          </button>
          {open === p.id && (
            <div style={{ ...card, marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
              <b>{t('pp_history')}</b>
              {(p.uses || []).filter((u) => !u.refunded).map((u) => (
                <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span>{date(u.date, lang)} · {u.group}</span><span style={hint}>{t(`pp_r_${u.reason}`)}</span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span>{date(p.created_at.slice(0, 10), lang)}</span><span style={hint}>{fill(t('pp_bought'), { p: money(p.price || 0) })}</span>
              </div>
              <div style={{ ...hint, marginTop: 4 }}>{t('pp_rule')}</div>
            </div>
          )}
        </div>
      ))}
      {renew.map((id) => <PassShop key={id} masterId={id} renew onPaid={load} />)}
    </div>
  );
};

/** Инструктор: выдать абонемент ученику (тариф, оплата). Если тарифов нет — быстро создать первый. */
export const IssuePassSheet: React.FC<{ telegramId: number; name: string; current?: ClassPassRow | null; onClose: () => void; onDone: () => void }> = ({ telegramId, name, current, onClose, onDone }) => {
  const { t } = useLanguage();
  const [tariffs, setTariffs] = useState<PassTariff[] | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [method, setMethod] = useState<'cash' | 'transfer' | ''>('cash');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ classes: '8', days: '35', price: '' });
  const load = () => fetchTariffs().then((l) => { setTariffs(l); setPicked((x) => x ?? l[0]?.id ?? null); }).catch(() => setTariffs([]));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tariff = tariffs?.find((x) => x.id === picked);

  const create = async () => {
    const classes = Number(draft.classes) || 8;
    setBusy(true);
    try {
      const x = await saveTariff({ name: fill(t('pp_classes_n'), { n: classes }), classes, days: Number(draft.days) || 30, price: draft.price ? Number(draft.price) : null, group_ids: [] });
      setPicked(x.id);
      await load();
    } catch (e: any) { tell(e?.message || t('gc_err')); } finally { setBusy(false); }
  };
  const issue = async () => {
    if (!tariff) return;
    setBusy(true);
    try {
      await issuePass({ telegram_id: telegramId, tariff_id: tariff.id, pay_method: method });
      (window as any).Telegram?.WebApp?.HapticFeedback?.notificationOccurred('success');
      onDone();
    } catch (e: any) { tell(e?.message || t('gc_err')); } finally { setBusy(false); }
  };

  return (
    <Sheet onClose={onClose}>
      <div style={{ fontSize: 20, fontWeight: 800 }}>{name || '—'}</div>
      {current && <div style={{ ...hint, marginTop: 2 }}>{fill(t('pp_current'), { pass: current.name, left: current.left == null ? '∞' : String(current.left) })}</div>}
      <div style={{ fontWeight: 700, margin: '16px 0 8px' }}>{t('pp_new')}</div>
      {tariffs && !tariffs.length && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={hint}>{t('pp_no_tariffs')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {(['classes', 'days', 'price'] as const).map((k) => (
              <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={hint}>{t(`pp_t_${k}`)}</span>
                <input inputMode="numeric" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value.replace(/\D/g, '') })} style={inputStyle} />
              </label>
            ))}
          </div>
          <PrimaryButton variant="soft" loading={busy} onClick={create}>{t('pp_t_create')}</PrimaryButton>
        </div>
      )}
      {(tariffs || []).map((x) => (
        <button key={x.id} type="button" onClick={() => setPicked(x.id)} style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, marginBottom: 8, cursor: 'pointer',
          fontFamily: 'inherit', textAlign: 'left', color: 'inherit',
          border: picked === x.id ? '2px solid #50C878' : '1px solid rgba(127,127,127,.25)', background: picked === x.id ? 'rgba(80,200,120,.12)' : 'transparent',
        }}>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><b>{x.name}</b>
            <span style={hint}>{x.classes ? fill(t('pp_classes_n'), { n: x.classes }) : t('pp_unlimited')} · {fill(t('pp_days'), { n: x.days })}</span></span>
          <b>{x.price != null ? money(x.price) : '—'}</b>
        </button>
      ))}
      {tariff && (
        <>
          <div style={{ fontWeight: 700, margin: '8px 0' }}>{t('pp_pay')}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([['cash', 'pp_cash'], ['transfer', 'pp_transfer'], ['', 'pp_later']] as const).map(([k, label]) => (
              <Chip key={k || 'later'} onCard active={method === k} onClick={() => setMethod(k)}>{t(label)}</Chip>
            ))}
          </div>
          <div style={{ ...hint, margin: '12px 0' }}>{fill(t('pp_note'), { d: tariff.days, name: (name || '').split(' ')[0] })}</div>
          <PrimaryButton loading={busy} onClick={issue}>{tariff.price != null ? fill(t('pp_go'), { p: money(tariff.price) }) : t('pp_go_free')}</PrimaryButton>
        </>
      )}
    </Sheet>
  );
};

/** Ученик: купить или продлить абонемент онлайн (окно оплаты Telegram). Ничего не показывает, если онлайн-оплата выключена. */
export const PassShop: React.FC<{ masterId: number; renew?: boolean; onPaid?: () => void }> = ({ masterId, renew, onPaid }) => {
  const { t } = useLanguage();
  const [shop, setShop] = useState<Shop | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    fetchPassShop(masterId).then((s) => { setShop(s); setPicked(s.tariffs[0]?.id ?? null); }).catch(() => setShop(null));
  }, [masterId]);
  if (!shop?.online || !shop.tariffs.length) return null;
  const tariff = shop.tariffs.find((x) => x.id === picked);

  const pay = async () => {
    if (!tariff) return;
    setBusy(true);
    setNote('');
    try {
      const { link } = await buyPass(tariff.id);
      const status = await openInvoice(link);
      if (status === 'paid') {
        (window as any).Telegram?.WebApp?.HapticFeedback?.notificationOccurred('success');
        setNote(t('pp_buy_done'));
        window.setTimeout(() => onPaid?.(), 1500); // абонемент выдаётся, когда бот получит оплату
      } else if (status === 'pending') setNote(t('pp_buy_wait'));
    } catch (e: any) { tell(e?.message || t('gc_err')); } finally { setBusy(false); }
  };

  return (
    <section style={{ ...card, marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 18, fontWeight: 800 }}>🎟 {t(renew ? 'pp_renew_title' : 'pp_buy_title')}</div>
      {shop.tariffs.map((x) => (
        <button key={x.id} type="button" onClick={() => setPicked(x.id)} style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, cursor: 'pointer',
          fontFamily: 'inherit', textAlign: 'left', color: 'inherit',
          border: picked === x.id ? '2px solid #50C878' : '1px solid rgba(127,127,127,.25)', background: picked === x.id ? 'rgba(80,200,120,.12)' : 'transparent',
        }}>
          <span style={{ width: 20, height: 20, borderRadius: 10, flex: '0 0 auto', boxSizing: 'border-box', border: picked === x.id ? '6px solid #50C878' : '2px solid rgba(127,127,127,.5)' }} />
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><b>{x.name}</b>
            <span style={hint}>{x.classes ? fill(t('pp_classes_n'), { n: x.classes }) : t('pp_unlimited')} · {fill(t('pp_days'), { n: x.days })}
              {x.classes && x.price ? ` · ${fill(t('pp_per_class'), { p: money(Math.round(x.price / x.classes)) })}` : ''}</span></span>
          <b>{money(x.price)}</b>
        </button>
      ))}
      <div style={hint}>{fill(t('pp_buy_hint'), { provider: shop.provider || 'Click / Payme' })}</div>
      {shop.test && <div style={{ ...hint, color: '#C46A00' }}>{t('pp_buy_test')}</div>}
      <PrimaryButton loading={busy} onClick={pay}>{tariff ? fill(t('pp_buy_go'), { p: money(tariff.price) }) : '…'}</PrimaryButton>
      {note && <div style={{ ...hint, textAlign: 'center' }}>{note}</div>}
      <div style={{ ...hint, textAlign: 'center' }}>{t('pp_buy_or')}</div>
    </section>
  );
};

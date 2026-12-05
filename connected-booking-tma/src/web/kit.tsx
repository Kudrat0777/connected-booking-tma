// Общие детали разделов веб-кабинета: шапка, карточки, чипы, таблицы, бейджи, выгрузка CSV.
import React from 'react';

import { useLanguage } from '../helpers/LanguageContext';
import { C, TONES, btn, localeOf } from './ui';
import { WebKey, wt } from './texts';

export function useT() {
  const { lang, t: tg } = useLanguage();
  return { lang, tg, t: (k: WebKey, v?: Record<string, string | number>) => wt(lang, k, v) };
}

export const money = (n: number | null | undefined) => (n == null ? '—' : Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' '));

export function shortDate(iso: string | null | undefined, lang: string, withYear = false): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00+05:00` : iso);
  const year = withYear && d.getFullYear() !== new Date().getFullYear();  // год — только если не текущий
  return d.toLocaleDateString(localeOf(lang), { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
}

export function dateTime(iso: string | null | undefined, lang: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(localeOf(lang), { timeZone: 'Asia/Tashkent', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Шапка раздела: заголовок, подпись и кнопки справа */
export const TopBar: React.FC<{ title: string; sub?: string; children?: React.ReactNode }> = ({ title, sub, children }) => (
  <div style={{ height: 64, flex: '0 0 auto', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 14, borderBottom: `1px solid ${C.line}`, background: '#fff', position: 'sticky', top: 0, zIndex: 2 }}>
    <b style={{ fontSize: 20 }}>{title}</b>
    {sub && <span style={{ color: C.hint, fontSize: 14 }}>{sub}</span>}
    <span style={{ marginLeft: 'auto' }} />
    {children}
  </div>
);

export const Body: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ flex: 1, display: 'flex', gap: 16, padding: '16px 20px', minHeight: 0, alignItems: 'flex-start' }}>{children}</div>
);

export const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ background: '#fff', borderRadius: 16, border: `1px solid ${C.line}`, boxSizing: 'border-box', ...style }}>{children}</div>
);

export const CardTitle: React.FC<{ title: string; sub?: string; right?: React.ReactNode }> = ({ title, sub, right }) => (
  <div style={{ padding: '16px 16px 8px', display: 'flex', alignItems: 'baseline', gap: 10 }}>
    <b style={{ fontSize: 16 }}>{title}</b>
    {sub && <span style={{ fontSize: 13, color: C.hint }}>{sub}</span>}
    {right && <span style={{ marginLeft: 'auto' }}>{right}</span>}
  </div>
);

export const SearchInput: React.FC<{ value: string; onChange: (v: string) => void; placeholder: string; width?: number }> = ({ value, onChange, placeholder, width = 280 }) => (
  <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={`🔍 ${placeholder}`} style={{
    height: 36, width, borderRadius: 10, border: 'none', background: C.page, padding: '0 12px', fontFamily: 'inherit', fontSize: 14, boxSizing: 'border-box',
  }} />
);

export const Chip: React.FC<{ on?: boolean; count?: number; onClick: () => void; children: React.ReactNode }> = ({ on, count, onClick, children }) => (
  <button type="button" onClick={onClick} style={{
    height: 32, padding: '0 12px', borderRadius: 16, fontFamily: 'inherit', fontSize: 13, fontWeight: 700, cursor: 'pointer',
    display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap',
    border: `1px solid ${on ? '#BFE6CE' : C.line}`, background: on ? C.soft : '#fff', color: on ? C.ink2 : C.ink,
  }}>
    {children}{count != null && <span style={{ color: on ? C.ink2 : C.hint, fontWeight: 600 }}>{count}</span>}
  </button>
);

export function Seg<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <span style={{ display: 'flex', padding: 3, borderRadius: 10, background: C.page, fontSize: 13, fontWeight: 600 }}>
      {items.map((it) => (
        <button key={it.key} type="button" onClick={() => onChange(it.key)} style={{
          padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600,
          background: value === it.key ? '#fff' : 'transparent', boxShadow: value === it.key ? '0 1px 2px rgba(0,0,0,.06)' : 'none',
        }}>{it.label}</button>
      ))}
    </span>
  );
}

export const selectStyle: React.CSSProperties = { ...btn('line', 34), paddingRight: 28, appearance: 'auto' as any, fontWeight: 600 };

const AV = [['#E8F1FD', '#1F5FAD'], ['#FDEFF4', '#B0306A'], ['#FFF3E0', '#B25E00'], ['#E9F7EF', '#1D7A46'], ['#F1ECFD', '#6236C2']];
export const Avatar: React.FC<{ name: string; seed?: number; size?: number; url?: string }> = ({ name, seed, size = 32, url }) => {
  const [bg, fg] = AV[Math.abs(seed ?? [...name].reduce((s, ch) => s + ch.charCodeAt(0), 0)) % AV.length];
  if (url) return <img src={url} alt="" width={size} height={size} style={{ borderRadius: size / 2, objectFit: 'cover', flex: '0 0 auto' }} />;
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  return (
    <span style={{ width: size, height: size, flex: '0 0 auto', borderRadius: size / 2, background: bg, color: fg, fontWeight: 800, fontSize: Math.round(size * 0.4), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{ini}</span>
  );
};

const BADGE = {
  grey: [C.page, C.hint], green: [C.soft, C.ink2], orange: [C.warnSoft, C.warn], blue: ['#E8F1FD', '#1F5FAD'], red: [C.redSoft, C.red],
} as const;
export const Badge: React.FC<{ kind?: keyof typeof BADGE; children: React.ReactNode }> = ({ kind = 'grey', children }) => (
  <span style={{ height: 22, padding: '0 8px', borderRadius: 6, background: BADGE[kind][0], color: BADGE[kind][1], fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>{children}</span>
);

/** Таблица на CSS grid: заголовок + строки; selected подсвечивает строку */
export function Table<R>({ cols, widths, rows, render, rowKey, onRow, selected, rowHeight = 56 }: {
  cols: string[]; widths: string[]; rows: R[]; render: (r: R) => React.ReactNode[]; rowKey: (r: R) => string | number;
  onRow?: (r: R) => void; selected?: string | number | null; rowHeight?: number;
}) {
  const tpl = widths.join(' ');
  return (
    <div role="table">
      <div role="row" style={{ display: 'grid', gridTemplateColumns: tpl, gap: 12, padding: '10px 16px', fontSize: 12, fontWeight: 700, color: C.hint, textTransform: 'uppercase', letterSpacing: '.02em', borderBottom: `1px solid ${C.line}` }}>
        {cols.map((c, i) => <span key={i} role="columnheader">{c}</span>)}
      </div>
      {rows.map((r) => {
        const k = rowKey(r);
        const on = selected != null && k === selected;
        return (
          <div key={k} role="row" onClick={onRow ? () => onRow(r) : undefined} style={{
            display: 'grid', gridTemplateColumns: tpl, gap: 12, padding: '0 16px', minHeight: rowHeight, alignItems: 'center', fontSize: 14,
            borderBottom: '1px solid #F0F1F3', cursor: onRow ? 'pointer' : 'default',
            background: on ? C.soft : 'transparent', boxShadow: on ? `inset 3px 0 0 ${C.green}` : 'none',
          }}>
            {render(r).map((cell, i) => <span key={i} role="cell" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>{cell}</span>)}
          </div>
        );
      })}
    </div>
  );
}

export const NameCell: React.FC<{ name: string; sub?: string }> = ({ name, sub }) => (
  <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
    <b style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</b>
    {sub && <span style={{ fontSize: 12, color: C.hint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</span>}
  </span>
);

export const Toggle: React.FC<{ on: boolean; onChange: (v: boolean) => void; label?: string }> = ({ on, onChange, label }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={(e) => { e.stopPropagation(); onChange(!on); }} style={{
    width: 40, height: 24, borderRadius: 12, border: 'none', padding: 0, cursor: 'pointer', position: 'relative', flex: '0 0 auto',
    background: on ? C.green : '#D5D7DB', transition: 'background .15s',
  }}>
    <span style={{ position: 'absolute', top: 2, left: on ? 18 : 2, width: 20, height: 20, borderRadius: 10, background: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,.2)', transition: 'left .15s' }} />
  </button>
);

export const Stat: React.FC<{ label: string; value: string; sub?: string; good?: boolean | null }> = ({ label, value, sub, good }) => (
  <div style={{ flex: 1, minWidth: 0, padding: '16px 18px', background: '#fff', border: `1px solid ${C.line}`, borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
    <span style={{ fontSize: 13, color: C.hint }}>{label}</span>
    <b style={{ fontSize: 26, letterSpacing: '-.01em', whiteSpace: 'nowrap' }}>{value}</b>
    {sub && <span style={{ fontSize: 12, fontWeight: 600, color: good == null ? C.hint : good ? C.ink2 : C.red }}>{sub}</span>}
  </div>
);

export const Empty: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ padding: '48px 24px', textAlign: 'center', color: C.hint, fontSize: 14 }}>{text}</div>
);

export const SidePanel: React.FC<{ width?: number; children: React.ReactNode }> = ({ width = 420, children }) => (
  <Card style={{ width, flex: '0 0 auto', position: 'sticky', top: 80, maxHeight: 'calc(100vh - 96px)', overflowY: 'auto' }}>{children}</Card>
);

export const CloseX: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
  <button type="button" aria-label={label} onClick={onClick} style={{ marginLeft: 'auto', border: 'none', background: 'none', fontSize: 22, color: C.hint, cursor: 'pointer', lineHeight: 1 }}>×</button>
);

export const MiniStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={{ padding: 10, borderRadius: 12, background: C.page, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
    <span style={{ fontSize: 12, color: C.hint }}>{label}</span><b style={{ fontSize: 16 }}>{value}</b>
  </div>
);

export const tone = (i: number) => TONES[i % TONES.length];

/** Скачать таблицу как CSV (Excel открывает с BOM и точкой с запятой) */
export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob([`\uFEFF${rows.map((r) => r.map(esc).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const field: React.CSSProperties = {
  height: 42, borderRadius: 10, border: `1px solid ${C.line}`, padding: '0 12px', fontFamily: 'inherit', fontSize: 14, background: '#fff', width: '100%', boxSizing: 'border-box',
};
export const fieldLabel: React.CSSProperties = { fontSize: 13, fontWeight: 700 };

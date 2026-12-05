// Раздел «Ссылки и QR»: главная ссылка с QR, ссылки по источникам со статистикой, ссылки мастеров, плакат.
import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';

import { CurrentMaster, TeamMember, fetchMyBusiness, setShortName } from '../helpers/api';
import { LINK_SOURCES, MAP_SOURCES, clientLink, copyText, masterShortLink, shareToTelegram, sourceLabel } from '../helpers/links';
import { C, btn } from './ui';
import { Avatar, Body, Card, CardTitle, Seg, Table, TopBar, useT } from './kit';
import { fetchTeamStats } from './Stats';

const qrPng = (text: string, width = 600) => QRCode.toDataURL(text, { margin: 2, width, color: { dark: '#14161A', light: '#FFFFFF' } });

function savePng(dataUrl: string, name: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  a.click();
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));

/** Плакат A5 в новом окне — сразу открывается печать (можно сохранить в PDF) */
function printPoster(title: string, link: string, qr: string, cta: string, scan: string) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page { size: A5; margin: 0 }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #14161A }
    .p { width: 148mm; height: 210mm; box-sizing: border-box; padding: 18mm 14mm; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8mm; text-align: center; background: linear-gradient(170deg, #E9F7EF, #fff 60%) }
    h1 { margin: 0; font-size: 26pt; line-height: 1.15 } .c { font-size: 17pt; font-weight: 700 } img { width: 90mm; height: 90mm }
    .s { font-size: 11pt; color: #62656B } .l { font-size: 12pt; font-weight: 700; color: #1D7A46; word-break: break-all }
  </style></head><body><div class="p"><h1>${esc(title)}</h1><div class="c">${esc(cta)}</div><img src="${qr}" alt=""><div class="s">${esc(scan)}</div><div class="l">${esc(link.replace(/^https?:\/\//, ''))}</div></div>
  <script>window.onload = () => setTimeout(() => window.print(), 300)</script></body></html>`);
  w.document.close();
}

const CopyBtn: React.FC<{ text: string; kind?: 'green' | 'line'; h?: number; small?: boolean }> = ({ text, kind = 'line', h = 36, small }) => {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <button type="button" style={{ ...btn(kind, h), ...(small ? { fontSize: 13 } : {}) }}
      onClick={(e) => { e.stopPropagation(); copyText(text).then(() => { setDone(true); window.setTimeout(() => setDone(false), 1500); }); }}>
      {done ? `✓ ${t('copied')}` : t('copy')}
    </button>
  );
};

export const LinksSection: React.FC<{ me: CurrentMaster; team: boolean; onChanged: () => void }> = ({ me, team, onChanged }) => {
  const { t, tg } = useT();
  const business = me.business;
  const title = team && business ? business.name : me.name;
  const link = useCallback((src = '') => (team && business ? clientLink('b', business.slug, src) : masterShortLink(me, src)), [team, business, me]);
  const [qr, setQr] = useState('');
  const [stats, setStats] = useState<Record<string, { visits: number; bookings: number }>>({});
  const [members, setMembers] = useState<TeamMember[]>([]);

  useEffect(() => { qrPng(link(), 480).then(setQr).catch(() => setQr('')); }, [link]);
  useEffect(() => {
    fetchTeamStats('month').then((s) => setStats(Object.fromEntries(s.sources.map((x) => [x.source, x])))).catch(() => setStats({}));
    if (team) fetchMyBusiness().then((b) => setMembers((b.members || []).filter((m) => m.is_active))).catch(() => setMembers([]));
  }, [team]);

  const total = Object.values(stats).reduce((a, x) => ({ visits: a.visits + x.visits, bookings: a.bookings + x.bookings }), { visits: 0, bookings: 0 });
  const sources = LINK_SOURCES.filter((s) => s.id && !MAP_SOURCES.includes(s.id));
  const [tab, setTab] = useState<'main' | 'maps'>('main');
  const editShort = async () => {
    const value = window.prompt(t('ln_short_q'), me.short_name || me.slug || '');
    if (value == null || !value.trim()) return;
    try { await setShortName(value.trim().toLowerCase()); onChanged(); } catch (e: any) { alert(e?.message || t('ln_short_err')); }
  };
  const poster = async () => printPoster(title, link('qr'), await qrPng(link('qr'), 900), t('poster_cta'), t('poster_scan'));
  const slug = (team && business ? business.slug : me.short_name || me.slug) || 'ctime';

  return (
    <>
      <TopBar title={t('links')} sub={t('ln_sub')}>
        <Seg items={[{ key: 'main', label: t('ln_tab_main') }, { key: 'maps', label: t('ln_tab_maps') }]} value={tab} onChange={setTab} />
      </TopBar>
      {tab === 'maps' && <MapsTab link={link} stats={stats} title={title} slug={slug} />}
      {tab === 'main' && <Body>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card>
            <div style={{ padding: 24, display: 'flex', gap: 28, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <div style={{ padding: 10, borderRadius: 16, border: `1px solid ${C.line}`, width: 200, height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {qr ? <img src={qr} alt="QR" width={200} height={200} /> : '…'}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" style={btn('line', 32)} onClick={async () => savePng(await qrPng(link(), 1200), `ctime-qr-${slug}.png`)}>{t('png')}</button>
                  <button type="button" style={btn('line', 32)} onClick={poster}>{t('poster')}</button>
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 280, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <span style={{ fontSize: 13, color: C.hint }}>{team ? t('ln_main_salon') : t('ln_main_master')}</span>
                <b style={{ fontSize: 24, letterSpacing: '-.01em', wordBreak: 'break-all' }}>{link().replace(/^https?:\/\//, '')}</b>
                <span style={{ fontSize: 14, color: C.hint, lineHeight: 1.5 }}>{t('ln_main_hint')}</span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <CopyBtn text={link()} kind="green" />
                  <button type="button" style={{ ...btn('line', 36), background: '#2AABEE', color: '#fff', border: 'none' }} onClick={() => shareToTelegram(link(), title)}>{t('share_tg')}</button>
                  {!team && <button type="button" style={btn('line', 36)} onClick={editShort}>{t('edit_address')}</button>}
                </div>
                <div style={{ display: 'flex', gap: 28, marginTop: 6, paddingTop: 14, borderTop: `1px solid ${C.line}`, fontSize: 13, color: C.hint }}>
                  <span><b style={{ display: 'block', fontSize: 20, color: C.ink }}>{total.visits}</b>{t('month_visits')}</span>
                  <span><b style={{ display: 'block', fontSize: 20, color: C.ink }}>{total.bookings}</b>{t('month_bookings')}</span>
                  {total.visits > 0 && <span><b style={{ display: 'block', fontSize: 20, color: C.ink2 }}>{Math.round((100 * total.bookings) / total.visits)}%</b>{t('conversion')}</span>}
                </div>
              </div>
            </div>
          </Card>
          <Card style={{ overflow: 'hidden' }}>
            <CardTitle title={t('ln_sources')} sub={t('ln_sources_hint')} />
            <Table cols={[t('c_where'), t('c_link'), t('c_visits_l'), t('c_bookings'), '']}
              widths={['minmax(0, 1.2fr)', 'minmax(0, 1.6fr)', '80px', '70px', '170px']}
              rows={sources} rowKey={(s) => s.id}
              render={(s) => [
                <><span style={{ fontSize: 20 }}>{s.emoji}</span><b>{sourceLabel(s.id, tg)}</b></>,
                <span style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, color: C.hint, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{link(s.id).replace(/^https?:\/\//, '')}</span>,
                stats[s.id]?.visits ? String(stats[s.id].visits) : '—',
                stats[s.id]?.bookings ? <b>{stats[s.id].bookings}</b> : '—',
                <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                  <CopyBtn text={link(s.id)} h={30} small />
                  <button type="button" style={{ ...btn('line', 30), fontSize: 13 }} onClick={async () => savePng(await qrPng(link(s.id), 1200), `ctime-qr-${slug}-${s.id}.png`)}>QR</button>
                </span>,
              ]} />
          </Card>
        </div>
        <div style={{ width: 340, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {team && members.length > 0 && (
            <Card>
              <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <b style={{ fontSize: 16 }}>{t('ln_masters')}</b>
                <span style={{ fontSize: 13, color: C.hint, lineHeight: 1.45 }}>{t('ln_masters_hint')}</span>
                {members.map((m) => (
                  <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 8, borderTop: '1px solid #F0F1F3' }}>
                    <Avatar name={m.name} size={30} url={m.avatar_url} />
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', fontSize: 13 }}>
                      <b>{m.name}</b>
                      <span style={{ color: C.hint, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{masterShortLink(m).replace(/^https?:\/\//, '')}</span>
                    </span>
                    <CopyBtn text={masterShortLink(m)} h={30} small />
                  </div>
                ))}
              </div>
            </Card>
          )}
          <Card>
            <div style={{ padding: 18, display: 'flex', gap: 16, alignItems: 'center' }}>
              <div style={{ width: 92, height: 130, borderRadius: 8, border: `1px solid ${C.line}`, background: 'linear-gradient(170deg, #E9F7EF, #fff)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, flex: '0 0 auto', padding: 6, boxSizing: 'border-box' }}>
                <b style={{ fontSize: 9, textAlign: 'center', lineHeight: 1.2 }}>{title}</b>
                {qr && <img src={qr} alt="" width={56} height={56} />}
                <span style={{ fontSize: 7, color: C.hint, textAlign: 'center' }}>{t('poster_cta')}</span>
              </div>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: C.hint, lineHeight: 1.45 }}>
                <b style={{ fontSize: 15, color: C.ink }}>{t('ln_poster')}</b>{t('ln_poster_hint')}
                <button type="button" style={{ ...btn('line', 34), alignSelf: 'flex-start', marginTop: 4 }} onClick={poster}>{t('ln_poster_btn')}</button>
              </span>
            </div>
          </Card>
        </div>
      </Body>}
    </>
  );
};

// ---------------- Вкладка «Карты» ----------------

const MAPS: { id: string; letter: string; color: string; help: string }[] = [
  { id: 'ym', letter: 'Я', color: '#FC3F1D', help: 'https://yandex.ru/support/sprav/manage/booking.html' },
  { id: 'dg', letter: '2', color: '#29B24A', help: '' },
  { id: 'gm', letter: 'G', color: '#4285F4', help: 'https://support.google.com/business/answer/6218037' },
];

const MapsTab: React.FC<{ link: (src?: string) => string; stats: Record<string, { visits: number; bookings: number }>; title: string; slug: string }> = ({ link, stats, title, slug }) => {
  const { t, tg } = useT();
  const [open, setOpen] = useState('ym');
  return (
    <Body>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ padding: '14px 16px', borderRadius: 14, background: C.soft, color: C.ink2, fontSize: 14, lineHeight: 1.5 }}>{t('mp_intro')}</div>
        {MAPS.map((m) => {
          const st = stats[m.id] || { visits: 0, bookings: 0 };
          const on = open === m.id;
          return (
            <Card key={m.id} style={{ boxShadow: on ? `0 0 0 2px ${C.green}` : 'none' }}>
              <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <span style={{ width: 40, height: 40, borderRadius: 12, background: m.color, color: '#fff', fontWeight: 900, fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{m.letter}</span>
                  <span style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column' }}>
                    <b style={{ fontSize: 16 }}>{sourceLabel(m.id, tg)}</b>
                    <span style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13, color: C.hint, wordBreak: 'break-all' }}>{link(m.id).replace(/^https?:\/\//, '')}</span>
                  </span>
                  <CopyBtn text={link(m.id)} kind="green" h={34} />
                  <button type="button" style={btn('line', 34)} onClick={async () => savePng(await qrPng(link(m.id), 1200), `ctime-qr-${slug}-${m.id}.png`)}>QR</button>
                </div>
                <div style={{ display: 'flex', gap: 22, fontSize: 13, color: C.hint, flexWrap: 'wrap' }}>
                  <span><b style={{ fontSize: 18, color: C.ink }}>{st.visits}</b> {t('mp_visits')}</span>
                  <span><b style={{ fontSize: 18, color: C.ink }}>{st.bookings}</b> {t('mp_books')}</span>
                  <span><b style={{ fontSize: 18, color: C.ink2 }}>{st.visits ? `${Math.round((100 * st.bookings) / st.visits)}%` : '—'}</b> {t('mp_conv')}</span>
                  <span style={{ marginLeft: 'auto' }}>{t('mp_30d')}</span>
                </div>
                {on ? (
                  <div style={{ padding: '12px 14px', borderRadius: 12, background: C.page, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, lineHeight: 1.45 }}>
                    <b>{t('mp_how')}</b>
                    {[1, 2, 3].map((n) => (
                      <span key={n} style={{ display: 'flex', gap: 10 }}>
                        <b style={{ width: 20, height: 20, borderRadius: 10, background: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto', fontSize: 12 }}>{n}</b>
                        {t(`mp_${m.id}_${n}` as any)}
                      </span>
                    ))}
                    {m.help && <a href={m.help} target="_blank" rel="noreferrer" style={{ color: C.ink2, fontWeight: 700 }}>{t('mp_help').split(':')[0]} ↗</a>}
                  </div>
                ) : (
                  <button type="button" onClick={() => setOpen(m.id)} style={{ alignSelf: 'flex-start', border: 'none', background: 'none', padding: 0, color: C.ink2, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{t('mp_how')} ›</button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      <div style={{ width: 340, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Card>
          <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ borderRadius: 18, border: `1px solid ${C.line}`, overflow: 'hidden' }}>
              <div style={{ height: 90, background: 'repeating-linear-gradient(45deg,#EEF3EA 0 14px,#E4ECDF 14px 28px)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>📍</div>
              <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <b>{title}</b>
                <span style={{ height: 34, borderRadius: 8, background: C.green, color: C.onGreen, fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{t('st_book')}</span>
              </div>
            </div>
            <span style={{ fontSize: 12, color: C.hint, lineHeight: 1.45 }}>{t('mp_opens')}</span>
          </div>
        </Card>
        <Card>
          <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, lineHeight: 1.45 }}>
            <b style={{ fontSize: 16 }}>{t('mp_where')}</b><span>{t('mp_where_1')}</span><span>{t('mp_where_2')}</span>
          </div>
        </Card>
      </div>
    </Body>
  );
};

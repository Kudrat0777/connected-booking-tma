// Раздел «Мастера»: команда салона, роли, видимость для клиентов, приглашение по ссылке.
import React, { useCallback, useEffect, useState } from 'react';

import { CurrentMaster, MyBusiness, TeamMember, fetchMyBusiness, regenerateInvite, updateTeamMember } from '../helpers/api';
import { copyText, inviteLink, shareToTelegram } from '../helpers/links';
import { professionLabel } from '../helpers/professions';
import { C, btn } from './ui';
import { Avatar, Badge, Body, Card, Empty, NameCell, Table, Toggle, TopBar, useT } from './kit';

export const TeamSection: React.FC<{ me: CurrentMaster; onCalendar: () => void }> = ({ me, onCalendar }) => {
  const { t, tg } = useT();
  const [b, setB] = useState<MyBusiness | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const owner = me.role === 'owner';

  const load = useCallback(() => { fetchMyBusiness().then(setB).catch(() => setB(null)); }, []);
  useEffect(load, [load]);
  useEffect(() => {
    if (menu == null) return undefined;
    const close = () => setMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menu]);

  const act = async (m: TeamMember, data: Parameters<typeof updateTeamMember>[1]) => {
    setMenu(null);
    if (data.action === 'remove' && !window.confirm(t('tm_remove_q', { name: m.name }))) return;
    try { await updateTeamMember(m.id, data); load(); } catch (e: any) { alert(e?.message || t('err')); }
  };
  const newLink = async () => {
    if (!window.confirm(t('tm_new_link_q'))) return;
    try { await regenerateInvite(); load(); } catch { alert(t('err')); }
  };

  const members = b?.members || [];
  const invite = b?.invite_code ? inviteLink(b.invite_code) : '';
  const ROLE = { owner: [t('role_owner'), 'green'], admin: [t('role_admin'), 'blue'], master: [t('role_master'), 'grey'] } as const;
  const sub = (m: TeamMember) => [ROLE[m.role][0], professionLabel(tg, m)].filter(Boolean).join(' · ');

  return (
    <>
      <TopBar title={t('masters')} sub={b ? t('tm_people', { n: members.length }) : ''}>
        {invite && <button type="button" style={btn('green', 38)} onClick={() => shareToTelegram(invite, t('tm_share_text', { name: b?.name || '' }))}>{t('tm_invite')}</button>}
      </TopBar>
      <Body>
        <Card style={{ flex: 1, minWidth: 0 }}>
          {!b ? <Empty text={t('loading')} /> : (
            <Table cols={[t('masters'), t('c_role'), t('c_services'), t('c_upcoming'), t('c_visible'), '']}
              widths={['minmax(170px, 2fr)', '120px', '56px', '100px', '170px', '36px']}
              rows={members} rowKey={(m) => m.id} rowHeight={60}
              render={(m) => {
                const canEdit = m.role !== 'owner' || m.id === me.id;
                return [
                  <><Avatar name={m.name} size={36} url={m.avatar_url} /><NameCell name={m.name} sub={sub(m)} /></>,
                  <Badge kind={ROLE[m.role][1]}>{ROLE[m.role][0]}</Badge>,
                  m.services_count ? String(m.services_count) : '—',
                  m.upcoming_bookings ? <b>{m.upcoming_bookings}</b> : '—',
                  <>{canEdit ? <Toggle on={m.is_active} label={t('c_visible')} onChange={(v) => act(m, { is_active: v })} /> : <Toggle on={m.is_active} onChange={() => undefined} />}
                    <span style={{ fontSize: 13, color: C.hint }}>{m.is_active ? t('visible') : t('hidden')}</span></>,
                  m.role === 'owner' ? '' : (
                    <span style={{ position: 'relative', marginLeft: 'auto' }}>
                      <button type="button" aria-label="…" onClick={(e) => { e.stopPropagation(); setMenu(menu === m.id ? null : m.id); }}
                        style={{ border: 'none', background: 'none', fontSize: 20, color: C.hint, cursor: 'pointer', padding: '0 6px' }}>⋯</button>
                      {menu === m.id && (
                        <div onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', right: 0, top: 30, width: 250, background: '#fff', borderRadius: 14, boxShadow: '0 12px 32px rgba(0,0,0,.14)', border: `1px solid ${C.line}`, padding: 6, zIndex: 5 }}>
                          {[
                            { label: t('tm_calendar'), run: () => { setMenu(null); onCalendar(); } },
                            ...(owner ? [m.role === 'admin'
                              ? { label: t('tm_make_master'), run: () => act(m, { role: 'master' }) }
                              : { label: t('tm_make_admin'), run: () => act(m, { role: 'admin' }) }] : []),
                            { label: m.is_active ? t('tm_hide') : t('tm_show'), run: () => act(m, { is_active: !m.is_active }) },
                            ...(owner ? [{ label: t('tm_remove'), run: () => act(m, { action: 'remove' }), danger: true }] : []),
                          ].map((it: any) => (
                            <button key={it.label} type="button" onClick={it.run} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 8, border: 'none', background: 'none', fontFamily: 'inherit', fontSize: 14, cursor: 'pointer', color: it.danger ? C.red : C.ink }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = C.page; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}>{it.label}</button>
                          ))}
                        </div>
                      )}
                    </span>
                  ),
                ];
              }} />
          )}
        </Card>
        <div style={{ width: 380, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {invite && (
            <Card>
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <b style={{ fontSize: 16 }}>{t('tm_inv_title')}</b>
                <span style={{ fontSize: 13, color: C.hint, lineHeight: 1.45 }}>{t('tm_inv_hint')}</span>
                <div style={{ height: 40, borderRadius: 10, background: C.page, display: 'flex', alignItems: 'center', padding: '0 12px', fontSize: 12, fontFamily: 'ui-monospace, Menlo, monospace', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{invite.replace(/^https?:\/\//, '')}</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" style={{ ...btn('line', 38), flex: 1 }} onClick={() => copyText(invite).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); })}>{copied ? `✓ ${t('copied')}` : t('copy')}</button>
                  <button type="button" style={{ ...btn('line', 38), flex: 1, background: '#2AABEE', color: '#fff', border: 'none' }} onClick={() => shareToTelegram(invite, t('tm_share_text', { name: b?.name || '' }))}>{t('tm_send')}</button>
                </div>
                <button type="button" onClick={newLink} style={{ border: 'none', background: 'none', padding: 0, textAlign: 'left', fontSize: 12, color: C.hint, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit' }}>{t('tm_new_link')}</button>
              </div>
            </Card>
          )}
          <Card>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, lineHeight: 1.45 }}>
              <b style={{ fontSize: 16 }}>{t('tm_roles')}</b>
              {([['owner', 'green', 'tm_r_owner'], ['admin', 'blue', 'tm_r_admin'], ['master', 'grey', 'tm_r_master']] as const).map(([r, k, text]) => (
                <div key={r} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}><Badge kind={k}>{ROLE[r][0]}</Badge><span style={{ color: C.hint }}>{t(text)}</span></div>
              ))}
            </div>
          </Card>
        </div>
      </Body>
    </>
  );
};

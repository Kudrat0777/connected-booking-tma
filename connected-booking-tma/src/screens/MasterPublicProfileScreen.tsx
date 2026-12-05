import { BRAND } from '../helpers/brand';
import { shareCard } from '../helpers/share';
import React, { useState, useEffect } from 'react';
import { Spinner, Button, Placeholder } from '@telegram-apps/telegram-ui';
import { KonnektikSticker } from '../components/Konnektik';
import { Avatar as UiAvatar, Badge, PrimaryButton, card, money } from '../components/ui';
import { useWhen } from './ClientHomeScreen';
import { fill } from '../helpers/translationsBusiness';

import { fetchMasterProfile, fetchMasterById, fetchPortfolio, fetchServices, getFullImageUrl } from '../helpers/api';
import { Konnektik } from '../components/Konnektik';
import { formatPhone } from '../helpers/phone';
import type { MasterPublicProfile, PortfolioItem, Service } from '../helpers/api';
import { ReviewsListScreen } from './ReviewsListScreen';
import { ClassSchedule } from '../components/ClassSchedule';
import { PassShop } from '../components/Passes';
import { PhotoGallery } from '../components/PhotoGallery';

// ИМПОРТИРУЕМ ХУК ЛОКАЛИЗАЦИИ
import { professionLabel } from '../helpers/professions';
import { cityLabel, mapLinks } from '../helpers/cities';
import { BrandIcon } from '../components/BrandIcon';
import { useLanguage } from '../helpers/LanguageContext';
import { masterShortLink } from '../helpers/links';
import { supports, useFullscreen } from '../helpers/tgx';

const LottieIcon = KonnektikSticker;

type Props = {
  masterId: number;
  onBack: () => void;
  onServiceClick?: (service: Service) => void;
};

export const MasterPublicProfileScreen: React.FC<Props> = ({ masterId, onBack, onServiceClick }) => {
  // ПОДКЛЮЧАЕМ ПЕРЕВОДЫ
  const { t, lang } = useLanguage();
  const when = useWhen();
  // На телефоне страница мастера — на весь экран, без шапки Telegram
  useFullscreen();

  const [master, setMaster] = useState<MasterPublicProfile | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [hasClasses, setHasClasses] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [isReviewsModalOpen, setIsReviewsModalOpen] = useState(false);
  // Работы на весь экран: index = null — сетка «Все работы»; fromGrid — вернуться к сетке по «Назад»
  const [gallery, setGallery] = useState<{ index: number | null; fromGrid: boolean } | null>(null);

  // Функция форматирования опыта работы с учетом перевода
  const formatExperience = (years?: number) => {
    if (!years) return t('experience_beginner');
    const lastDigit = years % 10;
    const lastTwo = years % 100;
    if (lastTwo >= 11 && lastTwo <= 14) return `${years} ${t('experience_years_5')}`;
    if (lastDigit === 1) return `${years} ${t('experience_years_1')}`;
    if (lastDigit >= 2 && lastDigit <= 4) return `${years} ${t('experience_years_24')}`;
    return `${years} ${t('experience_years_5')}`;
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError(false);
      try {
        let masterData = null;

        if (masterId > 1000000) {
            masterData = await fetchMasterProfile(masterId);
        } else {
            masterData = await fetchMasterById(masterId);
        }

        if (!masterData?.id) {
           setError(true);
           return;
        }

        setMaster(masterData);

        const internalId = masterData.id || masterId;

        const [portfolioData, servicesData] = await Promise.all([
          fetchPortfolio(internalId),
          fetchServices(internalId)
        ]);

        setPortfolio(portfolioData);
        setServices(servicesData);

      } catch (e) {
          console.error('Error loading master data:', e);
          setError(true);
      } finally {
          setLoading(false);
      }
    };
    loadData();
  }, [masterId]);

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (!tg) return;

    if (error) {
        tg.BackButton.show();
        tg.BackButton.onClick(onBack);
        tg.MainButton.hide();
        return () => { tg.BackButton.offClick(onBack); };
    }

    if (loading || !master) return;

    const handleBack = () => {
      if (gallery) {
          if (gallery.index !== null && gallery.fromGrid) setGallery({ index: null, fromGrid: false });
          else setGallery(null);
      } else if (isReviewsModalOpen) {
          setIsReviewsModalOpen(false);
      } else {
          onBack();
      }
    };

    const handleBook = () => {
      if (tg.HapticFeedback) tg.HapticFeedback.selectionChanged();
      startBooking();
    };

    tg.BackButton.onClick(handleBack);
    tg.BackButton.show();

    if (isReviewsModalOpen || gallery || !inTelegram || services.length === 0) {
        tg.MainButton.hide();
    } else {
        tg.MainButton.setParams({
            text: t('btn_online_booking'), // ПЕРЕВОД КНОПКИ
            color: BRAND.accent,
            text_color: BRAND.onAccent,
            is_active: true,
            is_visible: true
        });
        tg.MainButton.onClick(handleBook);
        tg.MainButton.show();
    }

    // Рядом с «Записаться» — «Поделиться»: ссылка на мастера в любой чат Telegram
    const handleShare = () => {
        shareCard({ master: master.id }, lang, masterShortLink(master as any, 'share'), t('links_share_master'));
    };
    const canShare = !!tg.SecondaryButton && supports('7.10') && inTelegram && !gallery && !isReviewsModalOpen
        && !!((master as any).short_name || (master as any).slug);
    if (canShare) {
        tg.SecondaryButton.setParams({ text: t('tg_share'), position: 'left', is_active: true, is_visible: true });
        tg.SecondaryButton.onClick(handleShare);
    }

    return () => {
      tg.BackButton.offClick(handleBack);
      tg.BackButton.hide();
      tg.MainButton.offClick(handleBook);
      tg.MainButton.hide();
      if (canShare) {
        tg.SecondaryButton.offClick(handleShare);
        tg.SecondaryButton.hide();
      }
    };
  }, [loading, master, error, onBack, isReviewsModalOpen, gallery, t, services]); // eslint-disable-line react-hooks/exhaustive-deps

  // В Telegram запись — нативной кнопкой внизу, в браузере — своей кнопкой на странице
  const inTelegram = ((window as any).Telegram?.WebApp?.platform || 'unknown') !== 'unknown';

  function startBooking() {
    if (services.length === 1 && onServiceClick) { onServiceClick(services[0]); return; }
    document.getElementById('services')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}>
        <Spinner size="l" />
      </div>
    );
  }

  if (error || !master) {
      return (
          <div style={{ backgroundColor: 'var(--ct-card)', minHeight: '100vh', paddingTop: 80 }}>
              <Placeholder
                  header={t('master_not_found')}
                  description={t('master_not_found_desc')}
                  action={<Button size="l" stretched onClick={onBack}>{t('to_main_page')}</Button>}
              >
                  <LottieIcon src="/stickers/duck_out.json" size={140} />
              </Placeholder>
          </div>
      );
  }

  const isAddressLink = !!master.address && master.address.includes('http');
  const hasPoint = master.latitude != null && master.longitude != null;
  const links = hasPoint ? mapLinks(master.latitude!, master.longitude!) : null;
  const openLink = (url: string) => {
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openLink) tg.openLink(url); else window.open(url, '_blank');
  };
  const today = master.today;
  const category = professionLabel(t, master);

  // Статус «работает сейчас» — только по настоящему графику мастера
  const statusChip = (() => {
    if (!today || today.state === 'unknown') return null;
    if (today.state === 'open') return <Badge tone="ok">● {fill(t('mp_open_until'), { time: today.closes || '' })}</Badge>;
    if (today.state === 'later') return <Badge tone="wait">{fill(t('mp_opens_at'), { time: today.opens || '' })}</Badge>;
    if (today.state === 'closed') return <Badge tone="off">{t('mp_closed_today')}</Badge>;
    return <Badge tone="off">{t('mp_day_off')}</Badge>;
  })();

  const triggerHaptic = (type: 'light' | 'selection' = 'selection') => {
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.HapticFeedback) {
        if (type === 'light') tg.HapticFeedback.impactOccurred('light');
        else tg.HapticFeedback.selectionChanged();
    }
  };

  return (
    <div style={{ paddingBottom: inTelegram ? 40 : 110, backgroundColor: 'var(--tg-theme-secondary-bg-color)', minHeight: '100vh', color: 'var(--tg-theme-text-color)' }}>
      {/* Обложка — первое фото работ; в полноэкранном режиме уходит под вырез экрана */}
      {portfolio.length > 0 && (
        <div style={{ height: 'calc(190px + var(--tg-top, 0px))', backgroundImage: `url(${getFullImageUrl(portfolio[0].image_url)})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
      )}
      {/* Шапка */}
      <div style={{ backgroundColor: 'var(--ct-card)', padding: portfolio.length > 0 ? '20px 16px 20px' : 'calc(28px + var(--tg-top, 0px)) 16px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', borderRadius: portfolio.length > 0 ? 24 : '0 0 24px 24px', marginTop: portfolio.length > 0 ? -24 : 0, position: 'relative' }}>
        <UiAvatar src={master.avatar_url} name={master.name} size={96} radius={30} />
        <div style={{ fontSize: 24, fontWeight: 800, marginTop: 14 }}>{master.name}</div>
        <div style={{ fontSize: 15, color: 'var(--tg-theme-hint-color)', marginTop: 4 }}>
          {[category, master.business?.kind === 'team' ? master.business.name : ''].filter(Boolean).join(' · ')}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 12 }}>
          {statusChip}
          {master.reviews_count > 0 ? (
            <button type="button" onClick={() => { triggerHaptic(); setIsReviewsModalOpen(true); }}
              style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
              <Badge tone="brand">★ {master.rating.toFixed(1)} · {master.reviews_count} {t('reviews')} ›</Badge>
            </button>
          ) : (
            <Badge tone="brand">{t('mp_new_master')}</Badge>
          )}
          {(master as any).experience_years > 0 && <Badge tone="off">{formatExperience((master as any).experience_years)}</Badge>}
        </div>

        {(master.next_free || master.next_class) && (
          <div style={{ marginTop: 16, width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 14, backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)', fontWeight: 600, fontSize: 15 }}>
            {master.next_free
              ? <>🕐 {fill(t('mp_nearest'), { when: when(master.next_free) })}</>
              : <>🧘 {fill(t('ch_next_class'), { when: when(master.next_class!.start) })} · {master.next_class!.name}</>}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '16px 16px 0' }}>
        {/* Групповые занятия (йога, фитнес) */}
        <ClassSchedule masterId={master.id} onLoaded={setHasClasses} shareLink={masterShortLink(master as any, 'share')} />
        {hasClasses && <PassShop masterId={master.id} />}

        {/* Услуг нет — честно говорим, а не ведём на пустую страницу */}
        {services.length === 0 && !hasClasses && (
          <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 12 }}>
            <Konnektik mood="think" size={64} />
            <div>
              <div style={{ fontWeight: 700 }}>{t('mp_no_services')}</div>
              <div style={{ fontSize: 14, color: 'var(--tg-theme-hint-color)', marginTop: 2, lineHeight: 1.35 }}>{t('mp_no_services_desc')}</div>
            </div>
          </div>
        )}

        {/* Услуги */}
        {services.length > 0 && (
          <div id="services">
            <div style={{ fontSize: 18, fontWeight: 700, margin: '4px 4px 10px' }}>{t('services_and_prices')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {services.map((s) => (
                <button key={s.id} type="button" onClick={() => { triggerHaptic(); onServiceClick?.(s); }}
                  style={{ ...card, display: 'flex', alignItems: 'center', gap: 12, border: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--tg-theme-text-color)', fontFamily: 'inherit', width: '100%' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{s.name}</div>
                    <div style={{ fontSize: 13, color: 'var(--tg-theme-hint-color)', marginTop: 2 }}>
                      {s.duration ? `${s.duration} ${t('min')}` : ''}{s.description ? ` · ${s.description}` : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flex: '0 0 auto' }}>
                    <div style={{ fontWeight: 700 }}>{money(s.price)}</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--brand-ink)', marginTop: 2 }}>{t('mp_choose')} ›</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* О мастере */}
        {master.bio && (
          <div style={card}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>{t('about_me')}</div>
            <div style={{ fontSize: 15, lineHeight: 1.5 }}>{master.bio}</div>
          </div>
        )}

        {/* Работы: первые 6, остальное — в галерее */}
        {portfolio.length > 0 && (
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
              <div style={{ fontWeight: 700 }}>{t('portfolio_header')}</div>
              {portfolio.length > 1 && (
                <button type="button" onClick={() => { triggerHaptic(); setGallery({ index: null, fromGrid: false }); }}
                  style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, color: 'var(--brand-ink)' }}>
                  {t('pf_all')} · {portfolio.length} ›
                </button>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {portfolio.slice(0, 6).map((item, i) => {
                const more = i === 5 && portfolio.length > 6 ? portfolio.length - 6 : 0;
                return (
                  <button key={item.id} type="button"
                    onClick={() => { triggerHaptic('light'); setGallery(more ? { index: null, fromGrid: false } : { index: i, fromGrid: false }); }}
                    style={{ position: 'relative', aspectRatio: '1/1', borderRadius: 10, overflow: 'hidden', border: 'none', padding: 0, cursor: 'pointer', backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}>
                    <img src={getFullImageUrl(item.image_url)} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    {more > 0 && (
                      <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)', color: '#fff', fontSize: 20, fontWeight: 800 }}>+{more}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Как найти: точка на карте — кнопки Яндекс и Google Карт; старый адрес текстом или ссылкой */}
        {(master.phone || master.address || hasPoint) && (
          <div style={card}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{t('contacts_header')}</div>
            {(master.address || hasPoint) && !isAddressLink && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '6px 0', fontSize: 15 }}>
                <span style={{ color: 'var(--brand-ink)', display: 'flex' }}><BrandIcon name="pin" size={20} /></span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span>{[cityLabel(master.city || '', lang), master.address].filter(Boolean).join(', ')}</span>
                  {master.address_note && <span style={{ fontSize: 13, color: 'var(--tg-theme-hint-color)' }}>{master.address_note}</span>}
                </span>
              </div>
            )}
            {hasPoint && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 6 }}>
                <button type="button" onClick={() => openLink(links!.yandex)} style={mapBtn}>{t('mp_yandex')}</button>
                <button type="button" onClick={() => openLink(links!.google)} style={mapBtn}>{t('mp_google')}</button>
              </div>
            )}
            {!hasPoint && isAddressLink && (
              <button type="button" onClick={() => openLink(master.address!)}
                style={{ border: 'none', background: 'none', padding: '6px 0', cursor: 'pointer', color: 'var(--brand-ink)', fontWeight: 600, fontSize: 15, fontFamily: 'inherit' }}>
                {t('open_in_map')}
              </button>
            )}
            {master.phone && (
              <a href={`tel:${master.phone}`} style={{ display: 'block', padding: '8px 0 2px', fontSize: 15, fontWeight: 600, color: 'var(--brand-ink)', textDecoration: 'none' }}>
                {formatPhone(master.phone)}
              </a>
            )}
          </div>
        )}
      </div>

      {/* Кнопка записи в браузере (в Telegram — нативная кнопка снизу) */}
      {!inTelegram && services.length > 0 && (
        <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, padding: '12px 16px 20px', backgroundColor: 'var(--tg-theme-secondary-bg-color)', boxShadow: '0 -4px 16px rgba(0,0,0,0.06)', zIndex: 20 }}>
          <PrimaryButton onClick={startBooking}>{t('btn_online_booking')}</PrimaryButton>
        </div>
      )}

      {isReviewsModalOpen && (
        <ReviewsListScreen masterId={master.id} onClose={() => setIsReviewsModalOpen(false)} />
      )}

      {gallery && (
        <PhotoGallery
          photos={portfolio.map((p) => p.image_url)}
          title={master.name}
          index={gallery.index}
          onIndex={(i) => setGallery((g) => ({ index: i, fromGrid: g?.index === null ? true : !!g?.fromGrid }))}
          onClose={() => setGallery(null)}
        />
      )}
    </div>
  );
};
const mapBtn: React.CSSProperties = {
  height: 42, borderRadius: 12, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 700,
  backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)',
};

export const API_BASE = import.meta.env.VITE_API_BASE || '/api';

import { useState, useEffect } from 'react';
import { currentSource } from './links';

export type Service = {
  id: number;
  name: string;
  master: number;
  price: number | null;
  duration: number | null;
  description: string;
  master_name: string;
  /** Через сколько дней звать клиента снова: null — по категории (rebook_default), 0 — не звать */
  rebook_days?: number | null;
  rebook_default?: number;
};

export async function fetchServices(masterId?: number): Promise<Service[]> {
  const url = new URL(`${API_BASE}/services/`, window.location.origin);

  if (masterId) {
    url.searchParams.set('master', String(masterId));
  }

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Failed to fetch services: ${res.status}`);
  }
  return res.json();
}

// --------- СЛОТЫ ---------

export type Slot = {
  id: number | null; // null — время рассчитано по рабочему графику, слота в базе ещё нет
  time: string; // ISO
  is_booked: boolean;
  service: {
    id: number;
    name: string;
    price: number | null;
    duration: number | null;
    description: string;
    master: number;
    master_name: string;
  };
};

export async function fetchSlotsForService(serviceId: number): Promise<Slot[]> {
  const url = new URL(`${API_BASE}/slots/for_service/`, window.location.origin);
  url.searchParams.set('service', String(serviceId));

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Failed to fetch slots: ${res.status}`);
  }
  const data = await res.json();
  return data as Slot[];
}

// --------- БРОНИ ---------

export type Booking = {
  id: number;
  name: string;
  client_name?: string | null;
  slot: Slot;
  created_at: string;
  telegram_id: number | null;
  username: string | null;
  photo_url: string | null;
  status: 'pending' | 'confirmed' | 'rejected';
  move_to?: string | null;      // клиент попросил перенос — ждёт ответа мастера
  move_count?: number;
  moved_at?: string | null;
  master_name: string | null;
  service_name: string | null;
  client_phone?: string;
  master_info?: {
    id: number;
    avatar_url: string;
    address: string;
    city: string;
    phone: string;
    latitude: number | null;
    longitude: number | null;
    business: string;
    duration: number | null;
    price: number | null;
  } | null;
  my_review?: { rating: number; text: string } | null;
  /** Клиент нажал «✅ Приду» под напоминанием за 2 часа */
  client_confirmed_at?: string | null;
};

export type CreateBookingPayload = {
  name: string;
  slot_id: number | null;
  service_id?: number; // запись по графику: услуга + время
  time?: string;
  telegram_id?: number | null;
  username?: string | null;
  photo_url?: string | null;
};

export async function createBooking(
  payload: CreateBookingPayload,
): Promise<Booking> {
  const res = await fetch(`${API_BASE}/bookings/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: payload.name,
      ...(payload.slot_id != null
        ? { slot_id: payload.slot_id }
        : { service_id: payload.service_id, time: payload.time }),
      telegram_id: payload.telegram_id ?? null,
      username: payload.username ?? null,
      photo_url: payload.photo_url ?? null,
      source: currentSource(),
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || `Failed to create booking: ${res.status}`);
  }

  return res.json();
}

// список броней для клиена
export async function fetchMyBookings(
  telegramId: number,
): Promise<Booking[]> {
  const url = new URL(`${API_BASE}/bookings/`, window.location.origin);
  url.searchParams.set('telegram_id', String(telegramId));

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Failed to fetch bookings: ${res.status}`);
  }
  return res.json();
}


export type MoveTimes = { times: string[]; can_move: boolean; moves_left: number };

/** Свободное время для переноса записи (кабинет может передать услугу другого мастера салона) */
export async function fetchMoveTimes(id: number, serviceId?: number): Promise<MoveTimes> {
  const res = await fetch(`${API_BASE}/bookings/${id}/move_times/${serviceId ? `?service=${serviceId}` : ''}`);
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.detail || '');
  return data;
}

/** Клиент переносит запись: moved — сразу, requested — ждёт ответа мастера */
export async function moveBooking(id: number, time: string): Promise<{ result: 'moved' | 'requested'; booking: Booking }> {
  const res = await fetch(`${API_BASE}/bookings/${id}/move/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ time }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.detail || '');
  return data;
}

/** Мастер или администратор переносит запись (service_id — услуга другого мастера салона) */
export async function rescheduleBooking(id: number, time: string, serviceId?: number, notify = true): Promise<Booking> {
  const res = await fetch(`${API_BASE}/bookings/${id}/reschedule/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ time, service_id: serviceId, notify }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.detail || '');
  return data;
}

export async function cancelBooking(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/bookings/${id}/`, {
    method: 'DELETE',
  });

  if (!res.ok && res.status !== 204) {
    const text = await res.text().catch(() => '');
    throw new Error(
      `Failed to cancel booking: ${res.status} ${res.statusText} ${text}`,
    );
  }
}

// --------- MASTER API ---------

// Авторизация мастера по телефону и паролю
export async function loginMasterWithPhone(phone: string, password: string, telegram_id: number) {
  const res = await fetch(`${API_BASE}/masters/login/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password, telegram_id }),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Ошибка авторизации. Проверьте данные.');
  }

  return res.json();
}

// Создание ус��уги мастером
export async function createServiceByMaster(
  telegram_id: number,
  name: string,
  price: number,
  duration: number,
  description?: string,
  rebook_days?: number | null,
) {
  const res = await fetch(`${API_BASE}/services/create_by_master/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ telegram_id, name, price, duration, description, rebook_days }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || 'Failed to create service');
  }
  return res.json();
}

// Получить список записей для мастера
export async function fetchMasterBookings(telegram_id: number, period?: 'today' | 'tomorrow' | 'week' | 'all', status?: string) {
  const params = new URLSearchParams({ telegram_id: String(telegram_id) });
  if (period) params.append('period', period);
  if (status) params.append('status', status);

  const res = await fetch(`${API_BASE}/bookings/for_master/?${params}`);
  if (!res.ok) throw new Error('Failed to fetch master bookings');
  return res.json(); // returns { items: Booking[], summary: {...} }
}

export async function confirmBooking(bookingId: number) {
  const res = await fetch(`${API_BASE}/bookings/${bookingId}/confirm/`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to confirm booking');
  return res.json();
}

// Отклонить бронь
export async function rejectBooking(bookingId: number) {
  const res = await fetch(`${API_BASE}/bookings/${bookingId}/reject/`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to reject booking');
  return res.json();
}

export async function fetchMyServices(telegram_id: number) {
  const res = await fetch(`${API_BASE}/services/my/?telegram_id=${telegram_id}`);
  if (!res.ok) throw new Error('Failed to fetch services');
  return res.json(); // returns Service[]
}

export async function bulkGenerateSlots(
  serviceId: number,
  startDate: string, // YYYY-MM-DD
  endDate: string,   // YYYY-MM-DD
  times: string[],   // ["09:00", "10:00", ...]
  weekdays: number[] // [0, 1, 2, 3, 4] (Пн-Пт)
) {
  const res = await fetch(`${API_BASE}/slots/bulk_generate/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service: serviceId,
      start_date: startDate,
      end_date: endDate,
      times: times,
      weekdays: weekdays
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to generate slots: ${text}`);
  }
  return res.json();
}


export type TodayStatus = {
  state: 'open' | 'later' | 'closed' | 'day_off' | 'unknown';
  opens: string | null;   // "10:00"
  closes: string | null;
};

export type MasterPublicProfile = {
  id: number;
  name: string;
  bio: string;
  avatar_url: string;
  rating: number;
  reviews_count: number;
  phone?: string;
  city?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  address_note?: string;
  category?: string;
  profession?: string;
  slug?: string;
  short_name?: string | null;
  today?: TodayStatus;        // настоящие часы работы сегодня
  next_free?: string | null;  // ближайшее свободное время (ISO)
  next_class?: { start: string; name: string; free: number | null } | null;  // инструктор групп: ближайшее занятие
  business?: { name: string; slug: string; kind: 'solo' | 'team'; logo_url?: string } | null;
};

export async function fetchMasters(params?: {
  search?: string;
  city?: string;
  category?: string;
  profession?: string;
  specialization?: string;
  ordering?: string;
}): Promise<MasterPublicProfile[]> {
  const url = new URL(`${API_BASE}/masters/`, window.location.origin);

  if (params) {
    if (params.search) url.searchParams.append('search', params.search);
    if (params.city) url.searchParams.append('city', params.city);
    if (params.category) url.searchParams.append('category', params.category);
    if (params.profession) url.searchParams.append('profession', params.profession);
    if (params.specialization) url.searchParams.append('specialization', params.specialization);
    if (params.ordering) url.searchParams.append('ordering', params.ordering);
  }

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error('Failed to fetch masters');
  return res.json();
}

export async function fetchMasterById(id: number): Promise<MasterPublicProfile> {
  const res = await fetch(`${API_BASE}/masters/${id}/`);
  if (!res.ok) throw new Error('Master not found');
  return res.json();
}

// НОВАЯ ФУНКЦИЯ ДЛЯ ПОЛУЧЕНИЯ МАСТЕРА ПО TELEGRAM ID ИЗ ДИПЛИНКА
export async function fetchMasterProfile(telegramId: number): Promise<MasterPublicProfile | null> {
  const res = await fetch(`${API_BASE}/masters/me/?telegram_id=${telegramId}`);
  if (!res.ok) {
    if (res.status === 404) return null; // Если мастера с таким ID нет
    throw new Error('Failed to fetch master profile');
  }
  return res.json();
}

// ДОБАВЛЕНО ПОЛЕ language
export async function updateMasterProfile(telegramId: number, data: {
  name?: string; bio?: string; phone?: string; city?: string; address?: string; language?: string;
  category?: string; profession?: string; experience_years?: number;
  latitude?: number | null; longitude?: number | null; address_note?: string;
}) {
  const res = await fetch(`${API_BASE}/masters/me_update/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ telegram_id: telegramId, ...data }),
  });
  if (!res.ok) throw new Error('Failed to update profile');
  return res.json();
}

/** Имя короткой ссылки ctime.uz/<имя>. Ошибка — текст для мастера («Это имя уже занято»). */
export async function setShortName(name: string): Promise<string> {
  const res = await fetch(`${API_BASE}/masters/me_update/`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ short_name: name }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.short_name && data.short_name[0]) || data.detail || '');
  return data.short_name || '';
}

// Загрузка аватарки
export async function uploadMasterAvatar(telegramId: number, file: File) {
  const formData = new FormData();
  formData.append('telegram_id', String(telegramId));
  formData.append('avatar', file);

  const res = await fetch(`${API_BASE}/masters/upload_avatar/`, {
    method: 'POST',
    body: formData, // Content-Type не нужен, браузер сам поставит multipart/form-data
  });
  if (!res.ok) throw new Error('Failed to upload avatar');
  return res.json(); // { avatar_url: "..." }
}


export type AnalyticsData = {
  revenue_period?: number;
  revenue_forecast?: number;
  earned?: number;            // Поддержка старого/нового бэкенда
  expected?: number;          // Поддержка старого/нового бэкенда
  total_completed?: number;
  completed_bookings?: number; // Поддержка старого/нового бэкенда
  canceled_bookings?: number;
  rejected_count?: number;
  cancel_rate?: number;
  unique_clients?: number;
  average_check?: number;
  top_services?: { slot__service__name: string; count: number; revenue: number }[];
  sources?: { source: string; visits: number; bookings: number }[];

  // Старые поля (на всякий случай, чтобы не было белого экрана)
  revenue_month?: number;
  total_bookings?: number;
};

export async function fetchMasterAnalytics(telegramId: number, period: string = 'month'): Promise<AnalyticsData> {
  const url = `${API_BASE}/masters/analytics/?telegram_id=${telegramId}&period=${period}`;
  console.log('Fetching analytics from:', url); // Логируем, чтобы видеть запрос
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch analytics: ${res.status}`);
  }
  return res.json();
}

// --- REVIEWS ---
export type Review = {
  id: number;
  author_name: string;
  rating: number;
  text: string;
  created_at: string;
  /** Публичный ответ мастера под отзывом */
  reply_text?: string;
  reply_at?: string | null;
};

/** Ответ мастера на отзыв. Пустой текст удаляет ответ. О первом ответе клиенту придёт сообщение. */
export async function replyToReview(reviewId: number, text: string): Promise<Review> {
  const res = await fetch(`${API_BASE}/reviews/${reviewId}/reply/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  return jsonOrThrow(res, 'Не удалось сохранить ответ');
}

/** Оценить визит. Тот же визит можно оценить снова — отзыв обновится, а не задвоится. */
export async function addReview(data: {
  booking_id?: number;
  master_id?: number; // если визит неизвестен — сервер возьмёт последний неоценённый визит к мастеру
  rating: number;
  text?: string;
  author_name?: string;
}): Promise<Review> {
  const res = await fetch(`${API_BASE}/reviews/add/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      booking: data.booking_id,
      master: data.master_id,
      rating: data.rating,
      text: data.text,
      author_name: data.author_name,
    }),
  });
  return jsonOrThrow(res, 'Не удалось отправить отзыв');
}

/** Одна запись клиента (для экрана отзыва по ссылке из бота). */
export async function fetchBooking(id: number): Promise<Booking> {
  return jsonOrThrow(await fetch(`${API_BASE}/bookings/${id}/`), 'Запись не найдена');
}

export async function fetchReviews(masterId: number, limit = 20): Promise<Review[]> {
  const res = await fetch(`${API_BASE}/reviews/?master=${masterId}&limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch reviews');
  return res.json();
}

export async function fetchMasterReviews(telegramId: number): Promise<Review[]> {
  const res = await fetch(`${API_BASE}/reviews/?master_telegram_id=${telegramId}`);
  if (!res.ok) throw new Error('Failed to fetch reviews');
  return res.json();
}

export async function deleteService(serviceId: number): Promise<void> {
  const res = await fetch(`${API_BASE}/services/${serviceId}/`, {
    method: 'DELETE',
  });
  if (!res.ok && res.status !== 204) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || 'Failed to delete service');
  }
}

export type PortfolioItem = {
  id: number;
  image_url: string;
};

export async function fetchPortfolio(masterId?: number, telegramId?: number): Promise<PortfolioItem[]> {
  let url = `${API_BASE}/portfolio/?`;
  if (masterId) url += `master_id=${masterId}`;
  else if (telegramId) url += `telegram_id=${telegramId}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to load portfolio');
  return res.json();
}


export async function uploadPortfolioPhoto(telegramId: number, file: File) {
  const formData = new FormData();
  formData.append('telegram_id', String(telegramId));
  formData.append('image', file);

  const res = await fetch(`${API_BASE}/portfolio/`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) throw new Error('Failed to upload photo');
  return res.json();
}

export async function deletePortfolioPhoto(photoId: number) {
  const res = await fetch(`${API_BASE}/portfolio/${photoId}/`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete photo');
}



// slot: готовый слот (id) или время по графику ({ serviceId, time });
// clientKey — «Записать снова» из базы клиентов (имя и телефон берутся из истории)
export async function createManualBooking(
  slot: number | { serviceId: number; time: string },
  clientName: string,
  phone: string,
  clientKey?: string,
) {
  const target = typeof slot === 'number'
    ? { slot_id: slot }
    : { service_id: slot.serviceId, time: slot.time };
  const res = await fetch(`${API_BASE}/bookings/manual_create/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...target, client_name: clientName, phone: phone, client_key: clientKey }),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to create manual booking');
  }

  // Возвращает объект Booking + поле is_new_client
  return res.json();
}

export async function deleteSlot(slotId: number) {
  const res = await fetch(`${API_BASE}/slots/${slotId}/`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete slot');
}

export const fetchUserProfile = async (telegramId: number) => {
    const response = await fetch(`${API_BASE}/users/${telegramId}/`);
    if (!response.ok) throw new Error('Failed to fetch profile');
    return response.json();
};

// ДОБАВЛЕНО ПОЛЕ language
export const updateUserProfile = async (telegramId: number, data: { first_name?: string; last_name?: string; phone?: string; language?: string }) => {
    const response = await fetch(`${API_BASE}/users/${telegramId}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update profile');
    return response.json();
};

/** role: удалить только профиль клиента или только кабинет мастера (без role сервер удалит оба). */
export const deleteAccount = async (telegramId: number, role?: 'client' | 'master') => {
  try {
    const response = await fetch(`${API_BASE}/users/${telegramId}/${role ? `?role=${role}` : ''}`, {
      method: 'DELETE',
    });
    if (response.status === 204 || response.status === 404) {
      return true;
    }
    throw new Error('Failed to delete account');
  } catch (e) {
    console.error('Delete account error:', e);
    throw e;
  }
};

export async function registerClient(data: {
  telegram_id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  phone?: string;
  language?: string;
}) {
  const res = await fetch(`${API_BASE}/users/register/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to register client');
  return res.json();
}

export async function registerMaster(data: {
  telegram_id: number;
  name: string;
  phone: string;
  password: string;
  category: string;
  profession?: string;
  city: string;
  experience_years: number;
}) {
  const res = await fetch(`${API_BASE}/masters/register/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.detail || 'Ошибка регистрации');
  }
  return res.json();
}

export async function checkClientProfile(telegramId: number) {
  try {
    const res = await fetch(`${API_BASE}/users/me/?telegram_id=${telegramId}`);
    if (res.ok) {
      return await res.json();
    }
    return null;
  } catch (e) {
    console.error('Check profile error:', e);
    return null;
  }
}

export const getFullImageUrl = (path?: string | null): string | undefined => {
  if (!path) return undefined;

  // API_BASE бывает и полным адресом (https://ctime.uz/api), и относительным (/api) —
  // во втором случае картинки берём с того же адреса, откуда открыто приложение.
  const origin = new URL(API_BASE, window.location.origin).origin;

  // Очищаем путь от любых локальных доменв, если они застряли в базе
  let cleanPath = path;
  if (path.includes('127.0.0.1') || path.includes('localhost') || path.includes('0.0.0.0')) {
    cleanPath = path.replace(/http:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0):\d+/g, '');
  }

  // Если это внешняя ссылка (например, Telegram аватарка)
  if (cleanPath.startsWith('http')) return cleanPath;

  // Если это наша картинка из /media/, добавляем слэш, если нужно
  cleanPath = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;

  // Без «?t=…»: у каждого загруженного файла своё имя, поэтому браузер может спокойно брать картинку из кэша
  return `${origin}${cleanPath}`;
};


export const useTunnelImage = (src?: string | null) => {
  const [blobUrl, setBlobUrl] = useState<string | undefined>(undefined);

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      const fullUrl = getFullImageUrl(src);
      if (!fullUrl) {
        if (isMounted) setBlobUrl(undefined);
        return;
      }

      try {
        const res = await fetch(fullUrl);
        if (!res.ok) throw new Error('Bad response');

        const blob = await res.blob();
        if (isMounted) {
            setBlobUrl(URL.createObjectURL(blob));
        }
      } catch (e) {
        console.error("Image load failed:", e);
        if (isMounted) {
            setBlobUrl(fullUrl);
        }
      }
    };

    load();

    return () => {
        isMounted = false;
    };
  }, [src]);

  return blobUrl;
};

// --------- ЗАВЕДЕНИЯ, КОМАНДА, ТАРГЕТ-ССЫЛКИ ---------

export type BusinessShort = {
  id: number;
  name: string;
  slug: string;
  kind: 'solo' | 'team';
  category: string;
  profession?: string;
  city: string;
  address: string;
  logo_url: string;
};

export type MasterRole = 'owner' | 'admin' | 'master';

export type TeamMember = {
  id: number;
  name: string;
  slug: string;
  role: MasterRole;
  avatar_url: string;
  category: string;
  profession?: string;
  phone: string;
  is_active: boolean;
  services_count: number;
  upcoming_bookings: number;
};

export type MyBusiness = BusinessShort & {
  description: string;
  phone: string;
  latitude: number | null;
  longitude: number | null;
  invite_code?: string;      // только владельцу и администратору
  members?: TeamMember[];    // только владельцу и администратору
  masters?: MasterPublicProfile[];
  my_role: MasterRole;
};

export type CurrentMaster = MasterPublicProfile & {
  telegram_id: number;
  slug: string;
  role: MasterRole;
  category: string;
  profession?: string;
  language?: string;
  experience_years: number;
  business: BusinessShort | null;
};

async function jsonOrThrow(res: Response, fallback: string) {
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || data.error || fallback);
  }
  return res.json();
}

export type OnboardPayload = {
  mode: 'solo' | 'team' | 'join';
  name: string;
  phone: string;
  category?: string;
  profession?: string;
  city?: string;
  experience_years?: number;
  business_name?: string;
  address?: string;
  invite_code?: string;
  language?: string;
};

export async function onboardMaster(data: OnboardPayload): Promise<CurrentMaster> {
  const res = await fetch(`${API_BASE}/masters/onboard/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return jsonOrThrow(res, 'Ошибка регистрации');
}

export async function fetchCurrentMaster(): Promise<CurrentMaster | null> {
  const res = await fetch(`${API_BASE}/masters/me/`);
  if (res.status === 404 || res.status === 401) return null;
  return jsonOrThrow(res, 'Не удалось загрузить профиль');
}

export async function fetchInviteInfo(code: string): Promise<BusinessShort | null> {
  const res = await fetch(`${API_BASE}/businesses/invite_info/?code=${encodeURIComponent(code)}`);
  if (!res.ok) return null;
  return res.json();
}

export async function fetchMyBusiness(): Promise<MyBusiness> {
  return jsonOrThrow(await fetch(`${API_BASE}/businesses/mine/`), 'Не удалось загрузить заведение');
}

/** Логотип салона: загрузить файл (сервер обрежет до квадрата 512) или убрать */
export async function uploadBusinessLogo(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('logo', file);
  const res = await fetch(`${API_BASE}/businesses/logo/`, { method: 'POST', body: fd });
  return (await jsonOrThrow(res, 'Не удалось загрузить логотип') as { logo_url: string }).logo_url;
}

export async function removeBusinessLogo(): Promise<void> {
  const res = await fetch(`${API_BASE}/businesses/logo/`, { method: 'DELETE' });
  await jsonOrThrow(res, 'Не удалось убрать логотип');
}

export async function updateMyBusiness(data: Partial<Pick<MyBusiness,
  'name' | 'category' | 'description' | 'phone' | 'city' | 'address'>>): Promise<MyBusiness> {
  const res = await fetch(`${API_BASE}/businesses/mine/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return jsonOrThrow(res, 'Не удалось сохранить');
}

export async function regenerateInvite(): Promise<{ invite_code: string }> {
  return jsonOrThrow(await fetch(`${API_BASE}/businesses/regenerate_invite/`, { method: 'POST' }),
    'Не удалось обновить ссылку');
}

export async function updateTeamMember(
  memberId: number,
  data: { role?: 'admin' | 'master'; is_active?: boolean; action?: 'remove' },
) {
  const res = await fetch(`${API_BASE}/businesses/members/${memberId}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return jsonOrThrow(res, 'Не удалось изменить мастера');
}

export type BusinessPublic = BusinessShort & {
  description: string;
  phone: string;
  latitude: number | null;
  longitude: number | null;
  masters: (MasterPublicProfile & { slug: string; role: MasterRole; category: string; profession?: string })[];
};

export async function fetchBusinessBySlug(slug: string): Promise<BusinessPublic | null> {
  const res = await fetch(`${API_BASE}/businesses/by_slug/${encodeURIComponent(slug)}/`);
  return res.ok ? res.json() : null;
}

export async function fetchMasterBySlug(slug: string): Promise<(MasterPublicProfile & { slug: string }) | null> {
  const res = await fetch(`${API_BASE}/masters/by_slug/${encodeURIComponent(slug)}/`);
  return res.ok ? res.json() : null;
}

export function trackVisit(data: { business?: string; master?: string; source?: string }) {
  // Аналитика не должна мешать приложению: ошибки игнорируем
  fetch(`${API_BASE}/track/visit/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).catch(() => {});
}

export type SourceStat = { source: string; visits: number; bookings: number };


// --------- РАБОЧИЙ ГРАФИК ---------

export type ScheduleDay = {
  weekday: number; // 0 = Пн … 6 = Вс
  is_working: boolean;
  start: string;   // "10:00"
  end: string;
  break_start: string;
  break_end: string;
};

export type TimeOffItem = { id: number; start_date: string; end_date: string; note: string };

export type MasterSchedule = {
  master_id: number;
  master_name: string;
  uses_schedule: boolean;
  slot_step: number;
  booking_horizon_days: number;
  min_lead_minutes: number;
  days: ScheduleDay[];
  time_off: TimeOffItem[];
  clashing_bookings?: number;
};

const scheduleQuery = (masterId?: number | null) => (masterId ? `?master_id=${masterId}` : '');

export async function fetchSchedule(masterId?: number | null): Promise<MasterSchedule> {
  return jsonOrThrow(await fetch(`${API_BASE}/masters/schedule/${scheduleQuery(masterId)}`), 'Не удалось загрузить график');
}

export async function saveSchedule(
  data: Pick<MasterSchedule, 'slot_step' | 'booking_horizon_days' | 'min_lead_minutes' | 'days'>,
  masterId?: number | null,
): Promise<MasterSchedule> {
  const res = await fetch(`${API_BASE}/masters/schedule/${scheduleQuery(masterId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return jsonOrThrow(res, 'Не удалось сохранить график');
}

export async function addTimeOff(
  data: { start_date: string; end_date: string; note?: string },
  masterId?: number | null,
): Promise<MasterSchedule> {
  const res = await fetch(`${API_BASE}/masters/time_off/${scheduleQuery(masterId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return jsonOrThrow(res, 'Не удалось добавить выходные');
}

export async function deleteTimeOff(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/masters/time_off/${id}/`, { method: 'DELETE' });
  if (!res.ok && res.status !== 204) throw new Error('Не удалось удалить');
}

// --------- КАЛЕНДАРЬ САЛОНА ---------

export type SalonBooking = {
  id: number;
  start: number; // минуты от полуночи по местному времени
  end: number;
  service: string;
  service_id: number;
  client_name: string;
  client_phone: string; // пусто, если нет прав видеть телефон
  status: 'pending' | 'confirmed';
  move_to?: string | null; // клиент попросил перенос — ждёт ответа
  source: string;
  client_key: string; // t<telegram_id> / p<телефон> — для карточки клиента
};

export type SalonColumn = {
  id: number;
  name: string;
  role: MasterRole;
  avatar_url: string;
  schedule: 'auto' | 'manual';
  day_off: boolean;
  working: { start: number; end: number; break_start: number | null; break_end: number | null } | null;
  bookings: SalonBooking[];
};

export type SalonDay = {
  date: string;
  business: string;
  can_manage: boolean;
  my_master_id: number;
  masters: SalonColumn[];
  summary: { total: number; pending: number };
};

export async function fetchSalonDay(date: string): Promise<SalonDay> {
  return jsonOrThrow(await fetch(`${API_BASE}/businesses/day/?date=${date}`), 'Не удалось загрузить календарь');
}

// --------- ЗАПИСЬ К ЛЮБОМУ СВОБОДНОМУ МАСТЕРУ ---------

export type SalonService = {
  key: string;
  name: string;
  masters_count: number;
  price_min: number | null;
  price_max: number | null;
  duration_min: number;
  duration_max: number;
};

export async function fetchSalonServices(slug: string): Promise<SalonService[]> {
  const res = await fetch(`${API_BASE}/businesses/by_slug/${encodeURIComponent(slug)}/services/`);
  return res.ok ? res.json() : [];
}

export async function fetchAnyMasterTimes(slug: string, serviceKey: string, days = 14): Promise<{ time: string; masters: number }[]> {
  const q = new URLSearchParams({ service: serviceKey, days: String(days) });
  const res = await fetch(`${API_BASE}/businesses/by_slug/${encodeURIComponent(slug)}/any_times/?${q}`);
  return res.ok ? res.json() : [];
}

export async function bookAnyMaster(slug: string, serviceKey: string, time: string, username?: string | null) {
  const res = await fetch(`${API_BASE}/businesses/by_slug/${encodeURIComponent(slug)}/book_any/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ service: serviceKey, time, source: currentSource(), username: username ?? null }),
  });
  return jsonOrThrow(res, 'Не удалось записаться') as Promise<Booking & { master: { id: number; name: string; slug: string } }>;
}


// --------- БАЗА КЛИЕНТОВ ---------

export type Customer = {
  key: string;            // t<telegram_id> или p<телефон>
  name: string;
  phone: string;
  telegram_id: number | null;
  username: string;
  visits: number;
  cancelled: number;
  upcoming: number;
  spent: number;
  first_visit: string | null;
  last_visit: string | null;
  next_visit: string | null;
  last_service: string;
  last_service_id: number | null;
  last_master: string;
  last_master_id: number | null;
  note: string;
};

export type CustomerDetail = Customer & {
  history: { id: number; time: string; service: string; master: string; price: number | null; status: string; source: string }[];
};

export type CustomerSort = 'recent' | 'visits' | 'spent' | 'lost';

export async function fetchCustomers(params: { q?: string; sort?: CustomerSort; scope?: 'team' | '' }): Promise<Customer[]> {
  const q = new URLSearchParams();
  if (params.q) q.set('q', params.q);
  if (params.sort) q.set('sort', params.sort);
  if (params.scope) q.set('scope', params.scope);
  return jsonOrThrow(await fetch(`${API_BASE}/customers/?${q}`), 'Не удалось загрузить клиентов');
}

export async function fetchCustomer(key: string): Promise<CustomerDetail> {
  return jsonOrThrow(await fetch(`${API_BASE}/customers/${encodeURIComponent(key)}/`), 'Клиент не найден');
}

export async function saveCustomerNote(key: string, text: string): Promise<{ note: string }> {
  const res = await fetch(`${API_BASE}/customers/${encodeURIComponent(key)}/note/`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  return jsonOrThrow(res, 'Не удалось сохранить заметку');
}

// --------- УСЛУГИ МАСТЕРА: изменение ---------

export async function updateService(
  id: number,
  data: { name?: string; price?: number | null; duration?: number | null; description?: string; rebook_days?: number | null },
): Promise<Service> {
  const res = await fetch(`${API_BASE}/services/${id}/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return jsonOrThrow(res, 'Не удалось сохранить услугу');
}

// ---------- Карта: адрес по точке и поиск адреса (через сервер, OpenStreetMap) ----------
export async function geoReverse(lat: number, lon: number, lang: string): Promise<string> {
  const res = await fetch(`${API_BASE}/geo/reverse/?lat=${lat}&lon=${lon}&lang=${lang}`);
  if (!res.ok) return '';
  return (await res.json()).address || '';
}
export type GeoHit = { address: string; full: string; lat: number; lon: number };
export async function geoSearch(q: string, lang: string): Promise<GeoHit[]> {
  const res = await fetch(`${API_BASE}/geo/search/?q=${encodeURIComponent(q)}&lang=${lang}`);
  return res.ok ? res.json() : [];
}
export async function makePortfolioCover(photoId: number) {
  const res = await fetch(`${API_BASE}/portfolio/${photoId}/make_cover/`, { method: 'POST' });
  if (!res.ok) throw new Error('cover failed');
  return res.json();
}

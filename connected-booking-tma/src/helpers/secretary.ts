// Бот-секретарь: настройки в кабинете мастера.
import { API_BASE } from './api';

export type SecretarySettings = {
  connected: boolean;
  can_reply: boolean;
  mode: 'always' | 'off_hours';
  answer_booking: boolean;
  greet_new: boolean;
  quiet_owner: boolean;
  signature: boolean;
  stats: { replies: number; bookings: number; new_clients: number };
};

export async function fetchSecretary(): Promise<SecretarySettings> {
  const res = await fetch(`${API_BASE}/secretary/`);
  if (!res.ok) throw new Error('secretary');
  return res.json();
}

export async function saveSecretary(patch: Partial<SecretarySettings>): Promise<SecretarySettings> {
  const res = await fetch(`${API_BASE}/secretary/`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error('secretary');
  return res.json();
}

// «Поделиться» карточкой: сервер готовит сообщение в Telegram, приложение открывает выбор чата.
// В старых версиях Telegram (без shareMessage) — как раньше: ссылка с текстом.
import { API_BASE } from './api';
import { shareToTelegram } from './links';
import { supports } from './tgx';

type Target = { master: number } | { group: number; date: string };

export async function shareCard(target: Target, lang: string, fallbackLink: string, fallbackText: string): Promise<void> {
  const w = (window as any).Telegram?.WebApp;
  let link = fallbackLink;
  if (w?.shareMessage && supports('8.0')) {
    try {
      const role = new URLSearchParams(window.location.search).get('role') || '';
      const res = await fetch(`${API_BASE}/share/`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...target, lang, role }),
      });
      if (res.ok) {
        const data = await res.json();
        link = data.link || link;
        if (data.id) {
          w.HapticFeedback?.impactOccurred('light');
          w.shareMessage(data.id);
          return;
        }
      }
    } catch { /* ниже — обычная ссылка */ }
  }
  if (link) shareToTelegram(link, fallbackText);
}

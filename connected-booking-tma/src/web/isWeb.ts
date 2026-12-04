// Веб-кабинет: сайт открыт в обычном браузере, а не внутри Telegram.
export function isWebMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (params.get('web') === '1') return true; // проверка на компьютере разработчика
  const tg = (window as any).Telegram?.WebApp;
  if (tg?.initData) return false;
  if (params.get('uid') || window.location.hash.includes('tgWebAppData')) return false;
  return true;
}

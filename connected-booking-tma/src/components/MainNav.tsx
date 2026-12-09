import React from 'react';
import './MainNav.css';

export type NavTab = { id: string; label: string; icon: React.ReactNode };

/** Нижняя панель главных экранов. Вид зависит от html[data-os]: стекло на iOS, Material на Android. */
export const MainNav: React.FC<{ tabs: NavTab[]; current: string; onChange: (id: string) => void; label?: string }> = ({
  tabs, current, onChange, label,
}) => (
  <nav className="ct-nav" aria-label={label}>
    {tabs.map((tab) => (
      <button key={tab.id} type="button" className="ct-nav__item" aria-current={tab.id === current ? 'page' : undefined}
        onClick={() => {
          if (tab.id !== current) {
            try { (window as any).Telegram?.WebApp?.HapticFeedback?.selectionChanged(); } catch { /* старый клиент */ }
          }
          onChange(tab.id);
        }}>
        <span className="ct-nav__icon">{tab.icon}</span>
        <span className="ct-nav__label">{tab.label}</span>
      </button>
    ))}
  </nav>
);

/** Шапка главного экрана: видна только в полноэкранном режиме на телефоне (html[data-fs="1"]). */
export const MainTop: React.FC<{ title: string }> = ({ title }) => (
  <header className="ct-top"><span className="ct-top__title">{title}</span></header>
);

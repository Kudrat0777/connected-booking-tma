import React from 'react';
import './MainNav.css';

export type NavTab = { id: string; label: string; icon: React.ReactNode };

/**
 * Нижняя панель главных экранов. Вид зависит от html[data-os]: стекло на iOS (выбранная вкладка — капсула,
 * которая плавно переезжает), Material на Android.
 */
export const MainNav: React.FC<{ tabs: NavTab[]; current: string; onChange: (id: string) => void; label?: string }> = ({
  tabs, current, onChange, label,
}) => (
  <nav className="ct-nav" aria-label={label}
    style={{ '--n': tabs.length, '--i': Math.max(0, tabs.findIndex((tab) => tab.id === current)) } as React.CSSProperties}>
    <span className="ct-nav__pill" aria-hidden="true" />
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

import React from 'react';

export function SettingsTile({ icon, title, subtitle, active, onClick }: { icon: React.ReactNode; title: string; subtitle?: string; active?: boolean; onClick?: () => void }) {
  return <button type="button" onClick={onClick} className="sc-tile" style={{ textAlign: 'left', borderColor: active ? 'rgba(102,116,255,.45)' : undefined, background: active ? 'var(--sc-accent-soft)' : undefined }}><span>{icon}</span><b>{title}</b>{subtitle && <span>{subtitle}</span>}</button>;
}

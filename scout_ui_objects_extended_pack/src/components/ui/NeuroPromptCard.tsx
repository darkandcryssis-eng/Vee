import React from 'react';

export function NeuroPromptCard({ icon, title, subtitle, onClick }: { icon: React.ReactNode; title: string; subtitle?: string; onClick?: () => void }) {
  return <button type="button" className="sc-tile" onClick={onClick} style={{ textAlign: 'left' }}><span>{icon}</span><b>{title}</b>{subtitle && <span>{subtitle}</span>}</button>;
}

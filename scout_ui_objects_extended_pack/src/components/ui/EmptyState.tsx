import React from 'react';
import { Button } from './Button';

export function EmptyState({ icon = '+', title, subtitle, actionLabel, onAction }: { icon?: React.ReactNode; title: string; subtitle?: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="sc-empty">
      <div style={{ fontSize: 28, marginBottom: 12 }}>{icon}</div>
      <h3 style={{ margin: 0, color: 'var(--sc-text)' }}>{title}</h3>
      {subtitle && <p style={{ margin: '8px auto 0', maxWidth: 360, color: 'var(--sc-text-3)', lineHeight: 1.45 }}>{subtitle}</p>}
      {actionLabel && <Button style={{ marginTop: 18 }} onClick={onAction}>{actionLabel}</Button>}
    </div>
  );
}

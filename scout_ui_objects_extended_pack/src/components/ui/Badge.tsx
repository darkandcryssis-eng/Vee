import React from 'react';

export type BadgeVariant = 'default' | 'accent' | 'hot';

export function Badge({ variant = 'default', className = '', children }: { variant?: BadgeVariant; className?: string; children: React.ReactNode }) {
  const mod = variant === 'default' ? '' : ` sc-badge--${variant}`;
  return <span className={`sc-badge${mod} ${className}`}>{children}</span>;
}

import React from 'react';

export function FilterPill({ active, children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return <button type="button" className={`sc-pill ${active ? 'is-active' : ''} ${className}`} {...props}>{children}</button>;
}

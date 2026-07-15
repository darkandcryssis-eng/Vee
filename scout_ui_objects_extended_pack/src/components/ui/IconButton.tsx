import React from 'react';

export function IconButton({ label, className = '', children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button aria-label={label} title={label} className={`sc-icon-btn ${className}`} {...props}>{children}</button>;
}

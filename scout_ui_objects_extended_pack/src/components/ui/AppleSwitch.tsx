import React from 'react';

export function AppleSwitch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label?: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`sc-switch ${checked ? 'is-on' : ''}`} onClick={() => onChange(!checked)} />;
}

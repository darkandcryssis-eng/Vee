import React from 'react';
import { Button } from './Button';

export function NeuroRoleCard({ icon, title, description, onSelect }: { icon: React.ReactNode; title: string; description: string; onSelect?: () => void }) {
  return <div className="sc-tile"><span>{icon}</span><b>{title}</b><span>{description}</span><Button variant="secondary" style={{ marginTop: 14 }} onClick={onSelect}>Выбрать роль</Button></div>;
}

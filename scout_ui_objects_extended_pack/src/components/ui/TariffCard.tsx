import React from 'react';
import { Button } from './Button';
import { Badge } from './Badge';

export function TariffCard({ name, price, active }: { name: string; price: string; active?: boolean }) {
  return <div className="sc-card sc-card-pad" style={{ borderColor: active ? 'rgba(102,116,255,.45)' : undefined }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{name}</b>{active && <Badge variant="accent">active</Badge>}</div><div className="sc-price" style={{ marginTop: 18 }}>{price}</div><Button style={{ marginTop: 18, width: '100%' }}>{active ? 'Текущий' : 'Выбрать'}</Button></div>;
}

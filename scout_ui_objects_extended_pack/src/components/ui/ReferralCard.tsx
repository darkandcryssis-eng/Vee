import React from 'react';
import { Button } from './Button';

export function ReferralCard({ link = 'https://t.me/KantHUB_bot?start=123456' }: { link?: string }) {
  return <div className="sc-card sc-card-pad"><b>Приглашайте друзей</b><p style={{ color: 'var(--sc-text-3)' }}>Получайте дни PRO за приглашения.</p><input className="sc-input" readOnly value={link} /><div style={{ display: 'flex', gap: 10, marginTop: 12 }}><Button variant="secondary">Копировать</Button><Button>Поделиться</Button></div></div>;
}

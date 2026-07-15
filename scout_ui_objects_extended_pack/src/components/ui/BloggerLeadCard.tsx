import React from 'react';
import { Button } from './Button';

export function BloggerLeadCard({ avatar, name, meta, description }: { avatar?: string; name: string; meta: string; description: string }) {
  return <article className="sc-card sc-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>{avatar && <img src={avatar} alt="" style={{ width: 44, height: 44, borderRadius: 999 }} />}<div><b>{name}</b><div style={{ color: 'var(--sc-text-3)', fontSize: 13 }}>{meta}</div></div></div><p style={{ color: 'var(--sc-text-2)', lineHeight: 1.45 }}>{description}</p><div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}><Button variant="secondary">Telegram</Button><Button variant="secondary">Почта</Button></div></article>;
}

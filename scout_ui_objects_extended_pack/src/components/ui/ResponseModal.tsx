import React from 'react';
import { Button } from './Button';

export function ResponseModal({ title = 'Отклик на заказ', onClose }: { title?: string; onClose?: () => void }) {
  return <div className="sc-card sc-card-pad" role="dialog" aria-modal="true" style={{ maxWidth: 520 }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><h2 style={{ margin: 0 }}>{title}</h2><Button variant="ghost" onClick={onClose}>×</Button></div><div className="sc-tags"><span className="sc-tag">Дружелюбный</span><span className="sc-tag">Уверенный</span><span className="sc-tag">Кратко</span></div><textarea className="sc-textarea" placeholder="Напишите, почему вы подходите для этого заказа…" style={{ marginTop: 16 }} /><div style={{ display: 'flex', gap: 10, marginTop: 16 }}><Button variant="secondary">Отмена</Button><Button>Отправить отклик</Button></div></div>;
}

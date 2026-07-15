import React from 'react';
import { Badge, Button, IconButton } from '../components/ui';
import { orders } from '../data/mockData';

export function OrderDetailScreen() {
  const order = orders[0];
  return (
    <div className="sc-phone-frame"><div className="sc-phone-frame__inner">
      <div className="sc-topbar"><span>‹</span><div></div><IconButton label="Сохранить">♡</IconButton></div>
      <div className="sc-detail-card">
        <Badge variant="accent">{order.source}</Badge>
        <h1 className="sc-h1" style={{ marginTop: 16 }}>{order.title}</h1>
        <div style={{ margin: '18px 0' }}><span className="sc-price">{order.price}</span><span className="sc-price-hint">{order.priceHint}</span></div>
        <p>{order.description} Важно чувство ритма, аккуратность и соблюдение дедлайнов. Портфолио обязательно.</p>
        <div className="sc-tags">{order.tags.map(tag => <span className="sc-tag" key={tag}>{tag}</span>)}</div>
      </div>
      <section className="sc-section sc-detail-card"><h3 className="sc-section-title">Детали</h3><p>Срок сдачи: 3–5 дней<br/>Язык: русский<br/>Исходники: Google Drive</p></section>
      <section className="sc-section sc-detail-card"><h3 className="sc-section-title">Требования</h3><p>Опыт в монтаже от 1 года, аккуратность, соблюдение дедлайнов.</p></section>
      <div className="sc-bottomnav"><IconButton label="Открыть">↗</IconButton><IconButton label="Пожаловаться">◇</IconButton><Button style={{ flex: 1 }}>Откликнуться</Button></div>
    </div></div>
  );
}

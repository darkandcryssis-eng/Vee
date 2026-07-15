import React from 'react';
import { Badge } from './Badge';
import { Button } from './Button';
import { IconButton } from './IconButton';

export type OrderCardProps = {
  source: string;
  title: string;
  description: string;
  price: string;
  priceHint?: string;
  tags?: string[];
  hot?: boolean;
  onRespond?: () => void;
  onSave?: () => void;
  onReport?: () => void;
  onOpen?: () => void;
  onMore?: () => void;
};

export function OrderCard({ source, title, description, price, priceHint, tags = [], hot, onRespond, onSave, onReport, onOpen, onMore }: OrderCardProps) {
  return (
    <article className="sc-order-card">
      <div className="sc-order-card__top">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Badge variant="accent">{source}</Badge>
          {hot && <Badge variant="hot">HOT</Badge>}
        </div>
        <div className="sc-order-card__actions">
          <IconButton label="В избранное" onClick={onSave}>♡</IconButton>
          <IconButton label="Пожаловаться" onClick={onReport}>◇</IconButton>
          <IconButton label="Еще" onClick={onMore}>•••</IconButton>
        </div>
      </div>
      <h3 className="sc-order-card__title">{title}</h3>
      <p className="sc-order-card__desc">{description}</p>
      <button className="sc-order-card__more" type="button">Подробнее⌄</button>
      <div className="sc-tags">{tags.map(tag => <span className="sc-tag" key={tag}>{tag}</span>)}</div>
      <div className="sc-order-card__footer" style={{ marginTop: 22 }}>
        <div><span className="sc-price">{price}</span>{priceHint && <span className="sc-price-hint">{priceHint}</span>}</div>
        <div className="sc-order-card__actions">
          <IconButton label="Открыть" onClick={onOpen}>↗</IconButton>
          <IconButton label="Поделиться">⇧</IconButton>
          <Button onClick={onRespond}>⚡ Отклик</Button>
        </div>
      </div>
    </article>
  );
}

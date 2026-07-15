import React from 'react';
import { OrderCardProps } from './OrderCard';
import { Badge } from './Badge';
import { Button } from './Button';
import { IconButton } from './IconButton';

export function RadarOrderCard(props: OrderCardProps & { onSkip?: () => void }) {
  const { source, title, description, price, priceHint, tags = [], hot, onRespond, onSave, onReport, onOpen, onSkip } = props;
  return (
    <article className="sc-radar-card">
      <div>
        <div className="sc-order-card__top">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Badge variant="accent">{source}</Badge>
            {hot && <Badge variant="hot">HOT</Badge>}
          </div>
          <div className="sc-order-card__actions">
            <IconButton label="В избранное" onClick={onSave}>♡</IconButton>
            <IconButton label="Пожаловаться" onClick={onReport}>◇</IconButton>
          </div>
        </div>
        <h2 className="sc-order-card__title">{title}</h2>
        <p className="sc-order-card__desc">{description}</p>
        <div className="sc-tags">{tags.map(tag => <span className="sc-tag" key={tag}>{tag}</span>)}</div>
      </div>
      <div>
        <div style={{ marginBottom: 18 }}><span className="sc-price">{price}</span>{priceHint && <span className="sc-price-hint">{priceHint}</span>}</div>
        <div className="sc-order-card__actions" style={{ justifyContent: 'space-between' }}>
          <IconButton label="Пропустить" onClick={onSkip}>×</IconButton>
          <IconButton label="Открыть" onClick={onOpen}>↗</IconButton>
          <Button onClick={onRespond}>⚡ Отклик</Button>
        </div>
      </div>
    </article>
  );
}

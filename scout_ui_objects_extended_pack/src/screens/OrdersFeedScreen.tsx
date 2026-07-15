import React, { useState } from 'react';
import { FilterPill, OrderCard, SegmentedControl } from '../components/ui';
import { orders } from '../data/mockData';

export function OrdersFeedScreen() {
  const [view, setView] = useState<'feed' | 'radar'>('feed');
  return (
    <div className="sc-phone-frame"><div className="sc-phone-frame__inner">
      <div className="sc-topbar"><span>☰</span><div className="sc-brandline"><b>Scout / KantHUB</b><span>мини-приложение</span></div><span>🔔</span></div>
      <h1 className="sc-h1">Заказы</h1>
      <SegmentedControl value={view} onChange={setView} options={[{ value: 'feed', label: 'Лента' }, { value: 'radar', label: 'Радар' }]} />
      <div className="sc-filter-row">{['Все', 'Монтаж', 'Reels', 'YouTube', 'Субтитры'].map((item, i) => <FilterPill key={item} active={i === 0}>{item}</FilterPill>)}</div>
      <div className="sc-stack">
        {orders.map((order) => <OrderCard key={order.title} {...order} onRespond={() => {}} />)}
      </div>
      <div className="sc-bottomnav"><button className="sc-bottomnav__item is-active">▦<span>Заказы</span></button><button className="sc-bottomnav__item">▣<span>Маркет</span></button><button className="sc-bottomnav__item">◎<span>Профиль</span></button></div>
    </div></div>
  );
}

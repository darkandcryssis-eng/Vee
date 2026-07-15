import React from 'react';
import { RadarOrderCard, SegmentedControl } from '../components/ui';
import { orders } from '../data/mockData';

export function RadarScreen() {
  return (
    <div className="sc-phone-frame"><div className="sc-phone-frame__inner">
      <div className="sc-topbar"><span>☰</span><div className="sc-brandline"><b>Scout / KantHUB</b><span>Радар</span></div><span>🔔</span></div>
      <SegmentedControl value="radar" onChange={() => {}} options={[{ value: 'feed', label: 'Лента' }, { value: 'radar', label: 'Радар' }]} />
      <p className="sc-side-note" style={{ textAlign: 'center' }}>← пропустить · → в избранное · ↑ следующий</p>
      <div style={{ display: 'grid', placeItems: 'center', minHeight: 610 }}>
        <RadarOrderCard {...orders[1]} onRespond={() => {}} onSkip={() => {}} onSave={() => {}} />
      </div>
      <div className="sc-bottomnav"><button className="sc-bottomnav__item">▦<span>Заказы</span></button><button className="sc-bottomnav__item is-active">◉<span>Радар</span></button><button className="sc-bottomnav__item">◎<span>Профиль</span></button></div>
    </div></div>
  );
}

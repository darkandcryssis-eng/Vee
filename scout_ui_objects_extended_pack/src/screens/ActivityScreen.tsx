import React from 'react';
import { ActivityCalendar, StatCard } from '../components/ui';

export function ActivityScreen() {
  return <div className="sc-phone-frame"><div className="sc-phone-frame__inner"><h1 className="sc-h1">Активность</h1><section className="sc-grid sc-grid--3 sc-section"><StatCard label="Сегодня" value="173" /><StatCard label="7 дней" value="482" /><StatCard label="Активных" value="48" /></section><section className="sc-card sc-card-pad sc-section"><div className="sc-mini-meta"><b>Май 2025</b><span>›</span></div><div className="sc-calendar-head">{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=><span key={d}>{d}</span>)}</div><ActivityCalendar /></section><section className="sc-card sc-card-pad sc-section"><h3 className="sc-section-title">Твоя серия 🔥</h3><div className="sc-price">7 дней подряд</div><p className="sc-sub">Отличная работа!</p></section></div></div>;
}

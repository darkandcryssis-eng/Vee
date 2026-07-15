import React, { useState } from 'react';
import './styles/scout-tokens.css';
import './styles/scout-components.css';
import { SegmentedControl, FilterPill, OrderCard, RadarOrderCard, SettingsTile, StatCard, ActivityCalendar, ReferralCard, TariffCard, SupportChat, NeuroRoleCard, NeuroPromptCard, MarketEmptyState } from './components/ui';

export function ScoutUIShowcase() {
  const [view, setView] = useState<'feed' | 'radar'>('feed');
  return (
    <main className="sc-app">
      <div className="sc-screen">
        <SegmentedControl value={view} onChange={setView} options={[{ value: 'feed', label: 'Лента' }, { value: 'radar', label: 'Радар' }]} />
        <div style={{ display: 'flex', gap: 8, margin: '16px 0', overflowX: 'auto' }}>
          {['Все', 'Reels', 'YouTube', 'Моушн', 'Свадьбы'].map((x, i) => <FilterPill active={i === 0} key={x}>{x}</FilterPill>)}
        </div>
        {view === 'feed' ? <OrderCard source="YouTube" hot title="Монтаж влога для YouTube канала" description="Нужен динамичный монтаж влога на 10–12 минут. Исходники есть, нужны субтитры, цветокор и музыка." tags={['10–15 мин', 'Динамика', 'Цветокор']} price="15 000—25 000 ₽" /> : <RadarOrderCard source="TikTok" hot title="Монтаж коротких видео для TikTok-аккаунта" description="Нужен монтаж 15–30 сек роликов, трендовые переходы, субтитры, быстрый ритм." tags={['Reels', 'TikTok', 'Тренды']} price="5 000—10 000 ₽" />}
        <section className="sc-grid sc-grid--3" style={{ marginTop: 20 }}>
          <SettingsTile icon="👤" title="Профиль" subtitle="Telegram, опыт" />
          <SettingsTile icon="★" title="Подписка" subtitle="Статус и PRO" active />
          <SettingsTile icon="✦" title="Нейро" subtitle="Заказчик и чат" />
        </section>
        <section className="sc-grid sc-grid--3" style={{ marginTop: 20 }}>
          <StatCard label="Сегодня" value="173" />
          <StatCard label="7 дней" value="482" />
          <StatCard label="Активных" value="48" />
        </section>
        <section className="sc-card sc-card-pad" style={{ marginTop: 20 }}><ActivityCalendar /></section>
        <section className="sc-grid sc-grid--2" style={{ marginTop: 20 }}><ReferralCard /><TariffCard name="PRO" price="990 ₽ / мес" active /></section>
        <section className="sc-grid sc-grid--2" style={{ marginTop: 20 }}><NeuroRoleCard icon="🤖" title="Нейро-заказчик" description="Тренируй переговоры с разными ролями клиентов" /><NeuroPromptCard icon="⚡" title="Нейро-чат" subtitle="Помощь с откликом, ценой и анализом" /></section>
        <section style={{ marginTop: 20 }}><MarketEmptyState /></section>
        <section style={{ marginTop: 20 }}><SupportChat /></section>
      </div>
    </main>
  );
}

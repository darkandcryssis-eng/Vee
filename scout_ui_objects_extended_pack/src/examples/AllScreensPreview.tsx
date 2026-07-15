import React from 'react';
import '../styles/scout-tokens.css';
import '../styles/scout-components.css';
import '../styles/scout-screens.css';
import {
  OrdersFeedScreen,
  RadarScreen,
  OrderDetailScreen,
  NeuroScreen,
  MarketScreen,
  BloggersScreen,
  ProfileScreen,
  SubscriptionScreen,
  ActivityScreen,
  SupportScreen,
  ResponseModalScreen,
} from '../screens';

const screens = [
  ['Лента заказов', <OrdersFeedScreen />],
  ['Карточка заказа', <OrderDetailScreen />],
  ['Радар', <RadarScreen />],
  ['Neuro', <NeuroScreen />],
  ['Маркет', <MarketScreen />],
  ['Блогеры / лиды', <BloggersScreen />],
  ['Профиль', <ProfileScreen />],
  ['Подписка / PRO', <SubscriptionScreen />],
  ['Активность', <ActivityScreen />],
  ['Поддержка', <SupportScreen />],
  ['Модалка отклика', <ResponseModalScreen />],
] as const;

export function AllScreensPreview() {
  return (
    <main className="sc-app">
      <div className="sc-screen">
        <div style={{ marginBottom: 28 }}>
          <p className="sc-side-note">Scout / KantHUB · расширенный UI pack</p>
          <h1 className="sc-h1" style={{ fontSize: 42 }}>Apple-like dark UI screens</h1>
          <p className="sc-sub" style={{ maxWidth: 760 }}>Готовые React-примеры экранов и компонентов для переноса в реальный проект.</p>
        </div>
        <div className="sc-phone-grid">
          {screens.map(([title, element], index) => (
            <section key={title}>
              <div className="sc-mini-meta" style={{ margin: '0 0 10px' }}><b>{index + 1}. {title}</b><span>TSX</span></div>
              {element}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}

import React from 'react';
import { Button, MarketEmptyState } from '../components/ui';

export function MarketScreen() {
  return (
    <div className="sc-phone-frame"><div className="sc-phone-frame__inner">
      <div className="sc-header-row"><div><h1 className="sc-h1">Маркет</h1><p className="sc-sub">Передай заказ другому монтажёру и забери процент.</p></div><Button>+ Разместить</Button></div>
      <section className="sc-card sc-card-pad"><MarketEmptyState /></section>
      <section className="sc-section"><h3 className="sc-section-title">Пример передачи</h3><article className="sc-transfer-card"><b>12 000 ₽ · комиссия 15%</b><p>Нужно смонтировать Reels-пакет для блогера. Передаю заказ тому, кто сможет забрать сегодня.</p><div className="sc-mini-meta" style={{ marginTop: 14 }}><span>@editor</span><span>Передан</span></div></article></section>
    </div></div>
  );
}

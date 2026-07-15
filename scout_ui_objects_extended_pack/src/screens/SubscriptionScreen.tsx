import React from 'react';
import { ReferralCard, TariffCard } from '../components/ui';

export function SubscriptionScreen() {
  return <div className="sc-phone-frame"><div className="sc-phone-frame__inner"><div className="sc-topbar"><span>‹</span><b>Подписка</b><span /></div><section className="sc-pro-card"><div className="sc-mini-meta"><b>Scout / KantHUB PRO</b><span>PRO</span></div><p className="sc-sub">Доступ ко всем возможностям платформы без ограничений.</p></section><section className="sc-section"><ReferralCard /></section><section className="sc-section"><h3 className="sc-section-title">Тарифы</h3><div className="sc-grid sc-grid--2"><TariffCard name="FREE" price="0 ₽" /><TariffCard name="PRO" price="990 ₽ / мес" active /></div></section></div></div>;
}

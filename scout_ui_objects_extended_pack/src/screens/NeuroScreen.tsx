import React, { useState } from 'react';
import { NeuroPromptCard, NeuroRoleCard, SegmentedControl } from '../components/ui';
import { prompts, roles } from '../data/mockData';

export function NeuroScreen() {
  const [mode, setMode] = useState<'client' | 'chat'>('client');
  return (
    <div className="sc-phone-frame"><div className="sc-phone-frame__inner">
      <div className="sc-topbar"><span>☰</span><div className="sc-brandline"><b>Scout / KantHUB</b><span>AI инструменты</span></div><span>🔔</span></div>
      <SegmentedControl value={mode} onChange={setMode} options={[{ value: 'client', label: 'Нейро-заказчик' }, { value: 'chat', label: 'Нейро-чат' }]} />
      <section className="sc-section">
        <h2 className="sc-section-title">Нейро-заказчик</h2>
        <div className="sc-grid sc-grid--3">{roles.map(([icon, title, description]) => <NeuroRoleCard key={title} icon={icon} title={title} description={description} />)}</div>
      </section>
      <section className="sc-section">
        <h2 className="sc-section-title">Нейро-чат</h2>
        <div className="sc-grid">{prompts.map(([icon, title, subtitle]) => <NeuroPromptCard key={title} icon={icon} title={title} subtitle={subtitle} />)}</div>
      </section>
    </div></div>
  );
}

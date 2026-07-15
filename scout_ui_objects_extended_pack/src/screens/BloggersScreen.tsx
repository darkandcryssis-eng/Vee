import React from 'react';
import { BloggerLeadCard, FilterPill, SearchInput } from '../components/ui';
import { bloggers } from '../data/mockData';

export function BloggersScreen() {
  return <div className="sc-phone-frame"><div className="sc-phone-frame__inner"><h1 className="sc-h1">Блогеры и каналы</h1><p className="sc-sub">Лиды, которым может пригодиться монтажёр.</p><div style={{ marginTop: 14 }}><SearchInput placeholder="Поиск по блогерам и каналам" /></div><div className="sc-filter-row">{['Все','YouTube','Instagram','TikTok','Telegram'].map((x,i)=><FilterPill key={x} active={i===0}>{x}</FilterPill>)}</div><div className="sc-stack">{bloggers.map(b=><BloggerLeadCard key={b.name} {...b} />)}</div></div></div>;
}

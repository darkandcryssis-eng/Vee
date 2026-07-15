import React from 'react';
import { SupportChat } from '../components/ui';

export function SupportScreen() {
  return <div className="sc-phone-frame"><div className="sc-phone-frame__inner"><div className="sc-topbar"><span>‹</span><b>Поддержка</b><span>•••</span></div><SupportChat /></div></div>;
}

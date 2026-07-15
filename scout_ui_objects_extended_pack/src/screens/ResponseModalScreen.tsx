import React from 'react';
import { Badge, Button, ResponseModal } from '../components/ui';

export function ResponseModalScreen() {
  return <div className="sc-phone-frame"><div className="sc-phone-frame__inner sc-modal-demo"><div style={{ position:'absolute', inset: 14, opacity:.38 }}><Badge variant="accent">YouTube</Badge><h1 className="sc-h1" style={{ marginTop: 12 }}>Монтаж влога для YouTube</h1><Button style={{ marginTop: 20 }}>Отклик</Button></div><div className="sc-modal-sheet"><ResponseModal title="Отклик на заказ" /></div></div></div>;
}

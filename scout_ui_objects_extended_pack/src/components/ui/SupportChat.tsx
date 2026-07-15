import React, { useState } from 'react';
import { ChatBubble } from './ChatBubble';
import { Button } from './Button';

export function SupportChat() {
  const [text, setText] = useState('');
  return <section className="sc-card sc-card-pad"><div className="sc-chat"><ChatBubble>Здравствуйте! Чем можем помочь?</ChatBubble><ChatBubble own>Не могу найти заказ, который понравился</ChatBubble></div><div style={{ display: 'flex', gap: 10, marginTop: 18 }}><input className="sc-input" placeholder="Напишите сообщение…" value={text} onChange={e => setText(e.target.value)} /><Button>➤</Button></div></section>;
}

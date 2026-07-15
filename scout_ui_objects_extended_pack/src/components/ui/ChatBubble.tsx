import React from 'react';

export function ChatBubble({ own, children, time }: { own?: boolean; children: React.ReactNode; time?: string }) {
  return <div className={`sc-bubble ${own ? 'sc-bubble--user' : 'sc-bubble--support'}`}>{children}{time && <small style={{ display: 'block', marginTop: 4, opacity: .65 }}>{time}</small>}</div>;
}

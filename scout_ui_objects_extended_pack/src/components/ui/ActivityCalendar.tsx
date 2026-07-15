import React from 'react';

export function ActivityCalendar({ days = Array.from({ length: 35 }, (_, i) => i % 4) }: { days?: number[] }) {
  return <div className="sc-calendar">{days.map((level, i) => <span key={i} className="sc-day" data-level={level} title={`День ${i + 1}: активность ${level}`} />)}</div>;
}

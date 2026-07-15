import React from 'react';

export function StatCard({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
  return <div className="sc-tile"><span>{label}</span><b style={{ fontSize: 28, marginTop: 8 }}>{value}</b>{detail && <span>{detail}</span>}</div>;
}

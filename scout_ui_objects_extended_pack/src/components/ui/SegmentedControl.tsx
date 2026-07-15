import React from 'react';

export function SegmentedControl<T extends string>({ value, options, onChange, className = '' }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  const activeIndex = Math.max(0, options.findIndex(o => o.value === value));
  return (
    <div className={`sc-segmented sc-segmented--${options.length} ${className}`} data-active={activeIndex}>
      <span className="sc-segmented__thumb" style={{ width: `calc(${100 / options.length}% - 4px)`, transform: `translateX(${activeIndex * 100}%)` }} />
      {options.map((option) => (
        <button key={option.value} type="button" className={`sc-segmented__btn ${option.value === value ? 'is-active' : ''}`} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

import React from 'react';

export function SearchInput(props: React.InputHTMLAttributes<HTMLInputElement>) { return <input className="sc-input" type="search" {...props} />; }
export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea className="sc-textarea" {...props} />; }
export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) { return <select className="sc-select" {...props} />; }

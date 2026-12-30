'use client';

import { useState } from 'react';

type CommaListInputProps = {
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
};

function toList(text: string) {
  return text
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

/** A list typed as "one, two". It keeps what is typed, so a comma or a space does not vanish mid-word. */
export function CommaListInput({ value, onChange, placeholder }: CommaListInputProps) {
  const [text, setText] = useState(value.join(', '));
  // A save, reset or restore may change the list from outside.
  const shown = JSON.stringify(toList(text)) === JSON.stringify(value) ? text : value.join(', ');

  return (
    <input
      value={shown}
      placeholder={placeholder}
      onChange={(event) => {
        setText(event.target.value);
        onChange(toList(event.target.value));
      }}
    />
  );
}

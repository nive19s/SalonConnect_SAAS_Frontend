import { useEffect, useRef, useState } from 'react';
import { TextField } from './Form';

interface Props {
  label: string;
  value: string;
  onSearch: (text: string) => void;
  hint?: string;
  placeholder?: string;
}

/** Searches while you type, after a short pause. */
export default function SearchField({ label, value, onSearch, hint, placeholder }: Props) {
  const [text, setText] = useState(value);
  const applied = useRef(value);
  const search = useRef(onSearch);
  search.current = onSearch;

  // The search was changed from outside, e.g. cleared by a link
  useEffect(() => {
    if (value === applied.current) return;
    applied.current = value;
    setText(value);
  }, [value]);

  useEffect(() => {
    const wanted = text.trim();
    if (wanted === applied.current) return;
    const timer = setTimeout(() => {
      applied.current = wanted;
      search.current(wanted);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <TextField type="search" label={label} hint={hint} placeholder={placeholder} value={text} maxLength={100}
      autoComplete="off" onChange={(event) => setText(event.target.value)} />
  );
}

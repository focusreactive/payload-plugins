"use client";

import { useEffect, useRef, useState } from "react";

const DEBOUNCE_MS = 300;

export function useDebouncedQuery(initialQuery: string, search: (query: string) => void) {
  const [value, setValue] = useState(initialQuery);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = () => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
  };

  useEffect(() => cancel, []);

  return {
    clear: () => {
      cancel();
      setValue("");
      if (value.trim()) {
        search("");
      }
    },
    change: (next: string) => {
      cancel();
      setValue(next);
      timer.current = setTimeout(() => search(next.trim()), DEBOUNCE_MS);
    },
    submit: () => {
      cancel();
      search(value.trim());
    },
    value,
  };
}

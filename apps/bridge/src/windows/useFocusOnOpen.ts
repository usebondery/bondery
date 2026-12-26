import { useEffect, useRef } from "react";

export function useFocusOnOpen<T extends HTMLElement>(token: string) {
  const ref = useRef<T>(null);

  useEffect(() => {
    if (token.length > 0) {
      ref.current?.focus();
    }
  }, [token]);

  return ref;
}

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

export const HEADER_KEY = "header";

export function menuItems(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];
}

/**
 * Where focus is in the popup menu. Items are found by `data-key`.
 *
 * `open` is true while the window has focus. `onItemFocus` records the focused row.
 */
export function useMenuFocus(menuRef: RefObject<HTMLDivElement | null>): {
  onItemFocus: (target: EventTarget) => void;
  open: boolean;
} {
  const [open, setOpen] = useState(false);
  const focusedKey = useRef<string | null>(null);

  useEffect(() => {
    // Each time the popup is shown: the menu has focus and no row is highlighted.
    const onFocus = () => {
      focusedKey.current = null;
      menuRef.current?.focus();
      setOpen(true);
    };
    const onBlur = () => setOpen(false);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    onFocus();
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
    };
  }, [menuRef]);

  // A live update keeps focus on the same action. If that row left, focus goes to the header.
  useLayoutEffect(() => {
    const key = focusedKey.current;
    const menu = menuRef.current;
    if (key === null || menu === null) {
      return;
    }
    const items = menuItems(menu);
    const target =
      items.find((item) => item.dataset["key"] === key) ??
      items.find((item) => item.dataset["key"] === HEADER_KEY) ??
      menu;
    if (document.activeElement !== target) {
      target.focus();
    }
  });

  const onItemFocus = (target: EventTarget) => {
    focusedKey.current = (target as HTMLElement).dataset["key"] ?? null;
  };

  return { onItemFocus, open };
}

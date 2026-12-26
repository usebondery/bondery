import { detachPromise } from "@bondery/helpers/async";
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { trayPopupLayout } from "../../lib/ipc";

/**
 * Tell Rust how tall the popup is, in CSS px, so it can size the window.
 *
 * It measures after each change of `content`, because a hidden window may not run observers,
 * and observes for later changes such as a font that loads.
 */
function usePopupHeight(surface: RefObject<HTMLElement | null>, content: unknown) {
  const reported = useRef(0);

  useLayoutEffect(() => {
    if (content !== null) {
      report(surface.current, reported);
    }
  }, [content, surface]);

  const ready = content !== null;
  useEffect(() => {
    const element = surface.current;
    if (!(ready && element)) {
      return;
    }
    const observer = new ResizeObserver(() => report(element, reported));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ready, surface]);
}

function report(element: HTMLElement | null, reported: RefObject<number>) {
  const height = Math.ceil(element?.getBoundingClientRect().height ?? 0);
  if (height > 0 && height !== reported.current) {
    reported.current = height;
    detachPromise(trayPopupLayout(height));
  }
}

export { usePopupHeight };

"use client";

import { type RefObject, useEffect, useState } from "react";
import classes from "./PhoneTitleBar.module.css";

/** Height of the shell top bar on a phone. */
const TOP_BAR_PX = 56;

export interface PhoneScrollTitleProps {
  /** Name of the item, such as a person or a group. */
  label: string;
  /** The large name in the page. The bar shows `label` when this is behind the top bar. */
  watch: RefObject<HTMLElement | null>;
}

/**
 * The item name in the phone top bar. It shows when the large name in the page scrolls away.
 * The page has the real heading, so assistive technology skips this copy.
 */
export function PhoneScrollTitle({ label, watch }: PhoneScrollTitleProps) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const target = watch.current;
    if (!target) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) {
          setShown(!entry.isIntersecting && entry.boundingClientRect.top < TOP_BAR_PX);
        }
      },
      { rootMargin: `-${TOP_BAR_PX}px 0px 0px 0px` },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [watch]);

  return (
    <span aria-hidden className={classes["scrollTitle"]} data-shown={shown || undefined}>
      {label}
    </span>
  );
}

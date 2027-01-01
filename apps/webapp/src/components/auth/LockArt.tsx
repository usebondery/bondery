import type { Ref } from "react";
import classes from "./LockArt.module.css";

/** `waiting` for the passkey, then `open`, or `denied` when the login failed. */
type LockState = "denied" | "open" | "waiting";

const SHIELD =
  "M41.8 9.2a13 13 0 0 1 12.4 0c6.8 3.7 14 6 21.5 6.9a12 12 0 0 1 10.5 11.2C87.4 53 76.5 75.5 54.7 87a14.5 14.5 0 0 1-13.4 0C19.5 75.5 8.6 53 9.8 27.3a12 12 0 0 1 10.5-11.2c7.5-.9 14.7-3.2 21.5-6.9z";

/** Decorative: the shield with the keyhole. The key turns, and the lock becomes a green check. */
export function LockArt({ ref, state }: { ref?: Ref<SVGSVGElement>; state: LockState | null }) {
  return (
    <svg
      aria-hidden="true"
      className={classes["root"]}
      data-state={state ?? undefined}
      data-testid="lock-art"
      fill="none"
      ref={ref}
      viewBox="0 0 96 96"
    >
      <defs>
        <linearGradient id="lock-light" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#faedff" />
        </linearGradient>
        <linearGradient id="lock-tint" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#edd9f7" />
          <stop offset="1" stopColor="#d8b1ea" />
        </linearGradient>
        <clipPath id="lock-half">
          <path d="M48 0h48v96H48z" />
        </clipPath>
        <clipPath id="lock-shape">
          <path d={SHIELD} />
        </clipPath>
      </defs>
      <path d={SHIELD} fill="url(#lock-light)" />
      <path clipPath="url(#lock-half)" d={SHIELD} fill="url(#lock-tint)" />
      <g clipPath="url(#lock-shape)">
        <path className={classes["shine"]} d="M-34 0h20l-26 96h-20z" />
      </g>
      <g className={classes["key"]}>
        <path className={classes["stem"]} d="M48 41v18" pathLength={1} />
        <circle className={classes["hole"]} cx="48" cy="41" r="9.5" />
        <circle className={classes["green"]} cx="48" cy="41" r="9.5" />
      </g>
      <path className={classes["check"]} d="M39 47.5l6.5 6.5 12-13" pathLength={1} />
    </svg>
  );
}

export type { LockState };

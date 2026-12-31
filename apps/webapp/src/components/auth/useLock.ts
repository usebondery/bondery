import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { LockState } from "./LockArt";

/** The lock in the panel: what it shows, and its element, to know when the motion is over. */
type LockPicture = {
  ref: RefObject<SVGSVGElement | null>;
  state: LockState | null;
};

type Lock = {
  /** Shakes the lock, then shows it at rest. */
  deny: () => Promise<void>;
  /** Turns the lock into the green check. Resolves when the check is drawn. */
  open: () => Promise<void>;
  picture: LockPicture;
  rest: () => void;
  wait: () => void;
};

/**
 * Moves the lock in the panel. `LockArt.module.css` alone says how long each motion takes. With
 * reduced motion, or with no lock on the page, there is no motion, so nothing waits.
 *
 * An open lock stays open while the next page loads. The Back button can bring the page back as
 * it was, so the lock goes to rest and `onRestore` runs.
 */
export function useLock(onRestore: () => void): Lock {
  const ref = useRef<SVGSVGElement>(null);
  const [state, setState] = useState<LockState | null>(null);

  const restore = useEffectEvent((event: PageTransitionEvent) => {
    if (event.persisted) {
      setState(null);
      onRestore();
    }
  });

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => restore(event);
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  const play = async (next: LockState) => {
    // The motion starts with the new state, so the state must be on the page before we look.
    flushSync(() => setState(next));
    const animations = ref.current?.getAnimations({ subtree: true }) ?? [];
    // `finished` rejects when a newer state replaces the motion. The wait is over then too.
    await Promise.allSettled(animations.map((animation) => animation.finished));
  };

  return {
    deny: async () => {
      await play("denied");
      // A new try can be running already.
      setState((current) => (current === "denied" ? null : current));
    },
    open: () => play("open"),
    picture: { ref, state },
    rest: () => setState(null),
    wait: () => setState("waiting"),
  };
}

export type { Lock, LockPicture };

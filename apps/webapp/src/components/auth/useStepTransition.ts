import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Time and curve of a step change. The style sheet of the shell has the same values. */
const STEP_DURATION_MS = 460;
const STEP_EASING = "cubic-bezier(0.3, 0, 0.2, 1)";

/**
 * Says if the card moved to another step since the page showed. The first paint must not move,
 * and content that arrives after the loader is still the first paint.
 */
export function useHasStepChanged(step: string, isLoading: boolean): boolean {
  const [seen, setSeen] = useState({ hasChanged: false, isLoading, step });

  if (seen.step !== step || seen.isLoading !== isLoading) {
    setSeen({
      hasChanged: seen.hasChanged || !(seen.isLoading || isLoading),
      isLoading,
      step,
    });
  }

  return seen.hasChanged;
}

/**
 * Lets an element grow or shrink to its new height when `key` changes. CSS cannot do this for
 * an `auto` height in every browser.
 */
export function useHeightTransition(key: string, isEnabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const heightRef = useRef(0);
  const keyRef = useRef(key);

  // The observer reports after layout effects, so they still read the height before a change.
  useEffect(() => {
    const node = ref.current;
    if (!node) {
      return;
    }

    const observer = new ResizeObserver(() => {
      heightRef.current = node.offsetHeight;
    });
    observer.observe(node, { box: "border-box" });
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (keyRef.current === key) {
      return;
    }
    keyRef.current = key;

    const node = ref.current;
    if (!(node && isEnabled)) {
      return;
    }

    // A running change of size or padding would give a height in between.
    for (const animation of node.getAnimations()) {
      animation.finish();
    }

    const from = heightRef.current;
    const to = node.offsetHeight;
    if (from === to) {
      return;
    }

    node.animate(
      [
        { flex: "none", height: `${from}px` },
        { flex: "none", height: `${to}px` },
      ],
      { duration: STEP_DURATION_MS, easing: STEP_EASING },
    );
  }, [key, isEnabled]);

  return ref;
}

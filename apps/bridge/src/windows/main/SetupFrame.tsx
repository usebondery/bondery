import { VisuallyHidden } from "@mantine/core";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import classes from "./SetupFrame.module.css";
import { SetupPanel } from "./SetupPanel";
import { type SetupChrome, SetupContext } from "./setupContext";

/**
 * The frame of every setup view: the brand panel and the action area with its column and its
 * pinned footer. It mounts once, so the panel only changes its step marks.
 */
function SetupFrame({ children }: { children: ReactNode }) {
  const [chrome, setChrome] = useState<SetupChrome>({ step: null });
  const [footerNode, setFooterNode] = useState<HTMLDivElement | null>(null);
  const [liveNode, setLiveNode] = useState<HTMLElement | null>(null);
  const { more, scrollRef } = useMoreBelow();
  const context = useMemo(() => ({ footerNode, liveNode, setChrome }), [footerNode, liveNode]);

  return (
    <SetupContext.Provider value={context}>
      <div className={classes["frame"]}>
        <main className={classes["main"]}>
          <div className={classes["scroll"]} ref={scrollRef}>
            <div className={classes["column"]}>{children}</div>
          </div>
          <div className={classes["footer"]} data-more={more || undefined}>
            <div className={classes["footerColumn"]} ref={setFooterNode} />
          </div>
          <VisuallyHidden aria-live="polite" ref={setLiveNode} />
        </main>
        <SetupPanel {...chrome} />
      </div>
    </SetupContext.Provider>
  );
}

/** True while content of the scroll area is still under its bottom edge. */
function useMoreBelow() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) {
      return;
    }
    const measure = () =>
      setMore(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 1);
    measure();
    scroller.addEventListener("scroll", measure);
    // jsdom has neither layout nor this observer.
    if (typeof ResizeObserver === "undefined") {
      return () => scroller.removeEventListener("scroll", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    for (const child of scroller.children) {
      observer.observe(child);
    }
    return () => {
      scroller.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);

  return { more, scrollRef };
}

export { SetupFrame };

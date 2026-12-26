import { PageScrollArea } from "@bondery/mantine-next/PageScrollArea";
import { VisuallyHidden } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import classes from "./SetupFrame.module.css";
import { SetupPanel } from "./SetupPanel";
import { type SetupChrome, SetupContext } from "./setupContext";

/** The same width as the media query in SetupFrame.module.css. */
const NARROW_QUERY = "(max-width: 599.98px)";

/**
 * The frame of every setup view: the brand panel and the action area with its column and its
 * pinned footer. It mounts once, so the panel only changes its step marks.
 */
function SetupFrame({ children }: { children: ReactNode }) {
  const [chrome, setChrome] = useState<SetupChrome>({ step: null });
  const [footerNode, setFooterNode] = useState<HTMLDivElement | null>(null);
  const [liveNode, setLiveNode] = useState<HTMLElement | null>(null);
  const { more, scrollRef } = useMoreBelow();
  const narrow = useMediaQuery(NARROW_QUERY, false, { getInitialValueInEffect: false }) === true;
  const context = useMemo(() => ({ footerNode, liveNode, setChrome }), [footerNode, liveNode]);

  return (
    <SetupContext.Provider value={context}>
      {/* A wide window scrolls the column only. A narrow one scrolls the whole frame. */}
      <PageScrollArea locked={!narrow}>
        <div className={classes["frame"]}>
          <main className={classes["main"]}>
            <PageScrollArea
              classNames={{ content: classes["scroll"], viewport: classes["viewport"] }}
              overscrollBehavior="auto"
              style={narrow ? { flex: "none" } : undefined}
              viewportRef={scrollRef}
            >
              <div className={classes["column"]}>{children}</div>
            </PageScrollArea>
            <div className={classes["footer"]} data-more={more || undefined}>
              <div className={classes["footerColumn"]} ref={setFooterNode} />
            </div>
            <VisuallyHidden aria-live="polite" ref={setLiveNode} />
          </main>
          <SetupPanel {...chrome} />
        </div>
      </PageScrollArea>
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

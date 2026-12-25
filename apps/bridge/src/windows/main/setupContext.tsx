import { VisuallyHidden } from "@mantine/core";
import { createContext, type ReactNode, useContext, useLayoutEffect } from "react";
import { createPortal } from "react-dom";

/** The step the panel marks. `null`: before the first step. */
export type SetupStep = 1 | 2 | 3 | "complete" | null;

export interface SetupChrome {
  accountName?: string | undefined;
  step: SetupStep;
}

export interface SetupContextValue {
  footerNode: HTMLElement | null;
  liveNode: HTMLElement | null;
  setChrome: (chrome: SetupChrome) => void;
}

/** Null outside the frame: a view rendered on its own then draws these parts in place. */
export const SetupContext = createContext<SetupContextValue | null>(null);

/** Tell the frame which step the view on screen belongs to. */
export function useSetupChrome(step: SetupStep, accountName?: string) {
  const setChrome = useContext(SetupContext)?.setChrome;
  useLayoutEffect(() => {
    setChrome?.({ accountName, step });
  }, [accountName, setChrome, step]);
}

/** Actions that stay at the bottom of the action area while the column scrolls. */
export function SetupFooter({ children }: { children: ReactNode }) {
  const setup = useContext(SetupContext);
  if (setup === null) {
    return <div>{children}</div>;
  }
  return setup.footerNode === null ? null : createPortal(children, setup.footerNode);
}

/** Say a change to a screen reader through the one live region of the frame. */
export function Announce({ text }: { text: string }) {
  const setup = useContext(SetupContext);
  if (setup === null) {
    return <VisuallyHidden role="status">{text}</VisuallyHidden>;
  }
  return setup.liveNode === null ? null : createPortal(text, setup.liveNode);
}

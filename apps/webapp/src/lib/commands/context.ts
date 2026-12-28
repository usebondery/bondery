// biome-ignore-all lint/nursery/useReactCompiler: the page slot must hold the latest value before child effects run
"use client";

import { useLayoutEffect, useRef } from "react";
import type { CommandPageContext } from "./types";

type ContextSlot = { current: CommandPageContext };

const slots: ContextSlot[] = [];

export function registerCommandPageContext(slot: ContextSlot): void {
  slots.push(slot);
}

export function unregisterCommandPageContext(slot: ContextSlot): void {
  const index = slots.lastIndexOf(slot);
  if (index >= 0) {
    slots.splice(index, 1);
  }
}

export function getCommandPageContext(): CommandPageContext {
  return slots.at(-1)?.current ?? {};
}

/** Publish page context for commands. Cleared when the page unmounts. */
export function useProvideCommandContext(value: CommandPageContext): void {
  const slotRef = useRef(value);
  slotRef.current = value;
  useLayoutEffect(() => {
    const slot = slotRef;
    registerCommandPageContext(slot);
    return () => {
      unregisterCommandPageContext(slot);
    };
  }, []);
}

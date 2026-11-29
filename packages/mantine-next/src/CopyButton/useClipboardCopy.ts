"use client";

import { detachPromise } from "@bondery/helpers/async";
import { useState } from "react";

const DEFAULT_COPIED_DURATION_MS = 2000;

interface UseClipboardCopyOptions {
  /** How long `isCopied` stays true after a copy, in ms. Default 2000. */
  duration?: number;
  /** Called after the text reaches the clipboard. */
  onCopied?: () => void;
  /** The text a copy writes to the clipboard. */
  value: string;
}

interface UseClipboardCopyResult {
  /** Writes `value` to the clipboard. */
  copy: () => void;
  /** True for `duration` ms after a successful copy. */
  isCopied: boolean;
}

/** Copy-to-clipboard state shared by `CopyButton` and the copy button of `CopyableInput`. */
function useClipboardCopy({
  duration = DEFAULT_COPIED_DURATION_MS,
  onCopied,
  value,
}: UseClipboardCopyOptions): UseClipboardCopyResult {
  const [isCopied, setIsCopied] = useState(false);

  function copy() {
    detachPromise(
      navigator.clipboard.writeText(value).then(() => {
        setIsCopied(true);
        onCopied?.();
        setTimeout(() => setIsCopied(false), duration);
      }),
    );
  }

  return { copy, isCopied };
}

export { useClipboardCopy };

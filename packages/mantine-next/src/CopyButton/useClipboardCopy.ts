"use client";

import { detachPromise } from "@bondery/helpers/async";
import { useEffect, useState } from "react";
import {
  type ClipboardCopyRequest,
  type ClipboardCopyState,
  createClipboardCopyController,
} from "#CopyButton/clipboardCopyController.js";

interface UseClipboardCopyResult {
  /** Writes `value` to the clipboard. */
  copy: () => void;
  /** `copied` or `failed` for a short time after a copy, else `idle`. Show both results. */
  state: ClipboardCopyState;
}

/** Copy-to-clipboard state for a control that shows its own result. */
function useClipboardCopy(request: ClipboardCopyRequest): UseClipboardCopyResult {
  const [state, setState] = useState<ClipboardCopyState>("idle");
  const [controller] = useState(() => createClipboardCopyController(setState));

  useEffect(() => () => controller.cancel(), [controller]);

  return { copy: () => detachPromise(controller.copy(request)), state };
}

export { useClipboardCopy };

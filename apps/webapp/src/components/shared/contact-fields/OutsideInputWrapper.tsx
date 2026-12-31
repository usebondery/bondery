"use client";

import { InputWrapperContext } from "@mantine/core";
import type { ReactElement, ReactNode } from "react";

/** The value that Mantine gives an input without an `Input.Wrapper` around it. */
const NO_INPUT_WRAPPER = {
  describedBy: undefined,
  getStyles: null,
  inputId: undefined,
  labelId: undefined,
  offsetBottom: false,
  offsetTop: false,
};

/** Keeps the label and the error of a surrounding `Input.Wrapper` away from a second control. */
export function OutsideInputWrapper({ children }: { children: ReactNode }): ReactElement {
  return <InputWrapperContext value={NO_INPUT_WRAPPER}>{children}</InputWrapperContext>;
}

import { bonderyTheme } from "@bondery/mantine-next/theme";
import { MantineProvider } from "@mantine/core";
import { type RenderResult, render } from "@testing-library/react";
import type { ReactElement } from "react";

export function windowProviders(ui: ReactElement): ReactElement {
  return <MantineProvider theme={bonderyTheme}>{ui}</MantineProvider>;
}

export function renderWindow(ui: ReactElement): RenderResult {
  return render(windowProviders(ui));
}

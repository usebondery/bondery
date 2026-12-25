import { BONDERY_NOTIFICATIONS_PROPS } from "@bondery/mantine-next/Notifications";
import { bonderyTheme } from "@bondery/mantine-next/theme";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { type RenderResult, render } from "@testing-library/react";
import type { ReactElement } from "react";

export function windowProviders(ui: ReactElement): ReactElement {
  return (
    <MantineProvider theme={bonderyTheme}>
      <Notifications {...BONDERY_NOTIFICATIONS_PROPS} />
      {ui}
    </MantineProvider>
  );
}

export function renderWindow(ui: ReactElement): RenderResult {
  return render(windowProviders(ui));
}

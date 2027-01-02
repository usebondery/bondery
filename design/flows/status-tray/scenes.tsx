/** Every card of the bottom-right corner, shown by the managers of the app with the app texts. */
import "./browser";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@bondery/mantine-next/styles";
import { bonderyTheme } from "@bondery/mantine-next/theme";
import type { AddressPinProgress, WebappRuntimeConfig } from "@bondery/schemas";
import { i18nConfig } from "@bondery/translations";
import { MantineProvider, v8CssVariablesResolver } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { I18nProvider } from "next-i18next/client";
import { type ContextType, type ReactNode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { AddressPinNotificationManager } from "@/components/address-pins/AddressPinNotificationManager";
import { EnrichStatusNotificationManager } from "@/components/extension/EnrichStatusNotificationManager";
import { ExtensionUpdateNotificationManager } from "@/components/extension/ExtensionUpdateNotificationManager";
import { setPendingQueueStatus, setState } from "@/lib/extension/enrichBatchStore";
import { statusNotificationsStore } from "@/lib/extension/statusNotificationsStore";
import { WebappRuntimeConfigContext } from "@/lib/platform/runtimeConfig.client";
import { addressPinKeys } from "@/lib/query/keys";
import AddressPins from "../../../packages/translations/src/locales/en/features/sections/AddressPins.json" with {
  type: "json",
};
import EnrichFromLinkedIn from "../../../packages/translations/src/locales/en/features/sections/EnrichFromLinkedIn.json" with {
  type: "json",
};
import ExtensionVersionCheck from "../../../packages/translations/src/locales/en/features/sections/ExtensionVersionCheck.json" with {
  type: "json",
};

const TOTAL = 430;
const WORKING: AddressPinProgress = {
  completedCount: 128,
  foundCount: 124,
  notFoundCount: 4,
  state: "running",
  totalCount: TOTAL,
};
const done = (notFoundCount: number, foundCount = TOTAL - notFoundCount): AddressPinProgress => ({
  completedCount: foundCount + notFoundCount,
  foundCount,
  notFoundCount,
  state: "idle",
  totalCount: foundCount + notFoundCount,
});

const queryClient = new QueryClient();
const setProgress = (progress: AddressPinProgress) =>
  queryClient.setQueryData(addressPinKeys.progress(), progress);

/** An empty feature list means that every feature works. */
const config = { features: [] } as unknown as WebappRuntimeConfig;
const router = { push: () => undefined } as unknown as ContextType<typeof AppRouterContext>;

/** A result card needs a tab that saw the work, so the work comes first. */
function Finish({ progress }: { progress: AddressPinProgress }) {
  useEffect(() => {
    const timer = setTimeout(() => setProgress(progress), 100);
    // The line of a closing card never stands still, so an image cannot wait for it.
    const stop = statusNotificationsStore.subscribe(({ notifications: cards }) => {
      if (cards.some(({ autoClose }) => typeof autoClose === "number")) {
        notifications.updateState(statusNotificationsStore, (all) =>
          all.map((card) => ({ ...card, autoClose: false })),
        );
      }
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [progress]);
  return null;
}

/** Pauses a run that works, as the Pause button does. */
function Pause() {
  useEffect(() => {
    const timer = setTimeout(() => {
      setState({ currentPerson: null, isRunning: false });
      setPendingQueueStatus({ completed: 7, failed: 0, pending: 25 });
    }, 100);
    return () => clearTimeout(timer);
  }, []);
  return null;
}

interface Scene {
  height: number;
  node?: ReactNode;
  /** Puts the app in the state of the scene, before the first render. */
  prepare: () => void;
  theme?: "dark" | "light";
}

const pins = (progress: AddressPinProgress, height = 130): Scene => ({
  height,
  prepare: () => setProgress(progress),
});
const finished = (progress: AddressPinProgress, height: number): Scene => ({
  ...pins(WORKING, height),
  node: <Finish progress={progress} />,
});
const enrich = () =>
  setState({
    completed: 7,
    currentPerson: { avatar: null, firstName: "Charles", id: "charles", lastName: "Babbage" },
    isRunning: true,
    totalEligible: 32,
  });

const SCENES: Record<string, Scene> = {
  "linkedin-stopped": {
    height: 160,
    node: <Pause />,
    prepare: enrich,
  },
  "linkedin-working": { height: 130, prepare: enrich },
  "pins-all-found": finished(done(0), 160),
  "pins-delayed": pins({ ...WORKING, state: "delayed" }),
  "pins-none-found": finished(done(3, 0), 160),
  "pins-some-missing": finished(done(14), 160),
  "pins-working": pins(WORKING),
  "pins-working-dark": { ...pins(WORKING), theme: "dark" },
  two: {
    height: 230,
    prepare: () => {
      enrich();
      setProgress(WORKING);
    },
  },
  update: {
    height: 180,
    node: <ExtensionUpdateNotificationManager />,
    prepare: () => undefined,
  },
};
const WIDTH = 480;

declare global {
  interface Window {
    scenes: Record<string, { height: number; width: number }>;
    showScene: (name: string) => void;
  }
}

window.scenes = Object.fromEntries(
  Object.entries(SCENES).map(([name, { height }]) => [name, { height, width: WIDTH }]),
);
window.showScene = (name) => {
  const { node, prepare, theme = "light" } = SCENES[name];
  prepare();
  createRoot(document.querySelector("#root") as HTMLElement).render(
    <MantineProvider
      cssVariablesResolver={v8CssVariablesResolver}
      forceColorScheme={theme}
      theme={bonderyTheme}
    >
      <WebappRuntimeConfigContext.Provider value={config}>
        <AppRouterContext.Provider value={router}>
          <QueryClientProvider client={queryClient}>
            <I18nProvider
              defaultNS={i18nConfig.defaultNS}
              i18nextOptions={{
                interpolation: i18nConfig.interpolation,
                keySeparator: i18nConfig.keySeparator,
                nsSeparator: i18nConfig.nsSeparator,
              }}
              language="en"
              resources={{ en: { AddressPins, EnrichFromLinkedIn, ExtensionVersionCheck } }}
              supportedLngs={["en"]}
            >
              <EnrichStatusNotificationManager />
              <AddressPinNotificationManager />
              {node}
            </I18nProvider>
          </QueryClientProvider>
        </AppRouterContext.Provider>
      </WebappRuntimeConfigContext.Provider>
    </MantineProvider>,
  );
};

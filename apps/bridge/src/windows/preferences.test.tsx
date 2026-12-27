import { notifications } from "@mantine/notifications";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import bridgeI18n from "../lib/i18n/i18n";
import * as ipc from "../lib/ipc";
import { AppProviders } from "../lib/ui/AppProviders";
import { TitleBar } from "./main/TitleBar";
import { PreferencesCard } from "./settings/PreferencesCard";

const GERMAN = /Deutsch/u;
const LANGUAGE_BUTTON = /^Language:/u;

vi.mock("../lib/ipc");

let stored: ipc.UiPreferences;
const listeners = new Set<() => void>();

beforeEach(async () => {
  // The instance is shared, so each test starts in English.
  await bridgeI18n.changeLanguage("en");
  vi.resetAllMocks();
  notifications.clean();
  listeners.clear();
  stored = { language: "en", theme: "dark" };
  vi.mocked(ipc.onBridgeChanged).mockImplementation(async (handler) => {
    listeners.add(handler);
    return () => listeners.delete(handler);
  });
  vi.mocked(ipc.uiPreferences).mockImplementation(async () => stored);
  // The core tells every webview after a change.
  vi.mocked(ipc.setUiLanguage).mockImplementation(async (language) => {
    stored = { ...stored, language };
    for (const listener of listeners) {
      listener();
    }
    return null;
  });
  vi.mocked(ipc.setUiTheme).mockResolvedValue(null);
});

describe("preferences in Settings", () => {
  it("shows the stored theme and sends a new one to the core", async () => {
    const user = userEvent.setup();
    render(<PreferencesCard />, { wrapper: AppProviders });
    expect(await screen.findByRole("radio", { name: "Dark" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Light" }));
    expect(ipc.setUiTheme).toHaveBeenCalledExactlyOnceWith("light");
  });

  it("changes the text and the page language at once", async () => {
    const user = userEvent.setup();
    render(<PreferencesCard />, { wrapper: AppProviders });
    await user.click(await screen.findByRole("button", { name: "Language: English" }));
    await user.click(await screen.findByRole("option", { hidden: true, name: GERMAN }));
    expect(ipc.setUiLanguage).toHaveBeenCalledExactlyOnceWith("de");
    await waitFor(() => expect(document.documentElement.lang).toBe("de"));
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByText("Einstellungen")).toBeInTheDocument();
  });

  it("shows a toast and no text in the card when a change does not save", async () => {
    const user = userEvent.setup();
    vi.mocked(ipc.setUiTheme).mockRejectedValue(new Error("refused"));
    const view = render(<PreferencesCard />, { wrapper: AppProviders });
    await user.click(await screen.findByRole("radio", { name: "Light" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work. Try again.");
    expect(screen.getByRole("alert")).toHaveClass("mantine-Notification-root");
    expect(screen.getAllByText("That didn't work. Try again.")).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    view.unmount();
  });
});

describe("setup title bar", () => {
  it("has no language or theme picker", () => {
    vi.mocked(ipc.isWindowMaximized).mockResolvedValue(false);
    vi.mocked(ipc.onWindowResized).mockResolvedValue(() => undefined);
    render(<TitleBar platform="windows" setup sidebar={false} />, { wrapper: AppProviders });
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: LANGUAGE_BUTTON })).not.toBeInTheDocument();
  });
});

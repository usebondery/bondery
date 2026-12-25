import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WelcomeView } from "../../lib/ipc";
import { renderWindow, windowProviders } from "../../test/render";
import { WelcomePanel, type WelcomePanelProps } from "./WelcomePanel";

const BUILD_SERVER_HOST = "bondery.build.test";
const OWN = "https://bondery.example.com";

function view(overrides: Partial<WelcomeView> = {}): WelcomeView {
  return {
    defaultServer: true,
    errorCode: null,
    host: BUILD_SERVER_HOST,
    needsMove: false,
    phase: "idle",
    serverAddress: `https://${BUILD_SERVER_HOST}`,
    showMoveStep: false,
    signInUrl: null,
    typedAddress: null,
    ...overrides,
  };
}

const ownView = (overrides: Partial<WelcomeView> = {}) =>
  view({
    defaultServer: false,
    host: "bondery.example.com",
    serverAddress: OWN,
    ...overrides,
  });

function screenWith(shown: WelcomeView, props: Omit<WelcomePanelProps, "view">) {
  return <WelcomePanel {...props} view={shown} />;
}

const inPageAlert = () => document.querySelector(".mantine-Alert-root");

function render(shown: WelcomeView, extra: Partial<WelcomePanelProps> = {}) {
  const props = {
    copied: false,
    onCancel: vi.fn(),
    onContinueWithoutMove: vi.fn(),
    onCopyLink: vi.fn(),
    onOpenApplications: vi.fn(),
    onOpenBrowser: vi.fn(),
    onSignIn: vi.fn(),
    onUpdate: vi.fn(),
    ...extra,
  };
  const result = renderWindow(screenWith(shown, props));
  const show = (next: WelcomeView) => result.rerender(windowProviders(screenWith(next, props)));
  return { ...result, props, show };
}

const button = (name: string) => screen.getByRole("button", { name });
const field = () => screen.getByRole("textbox", { name: "Server address" });
const heading = (name: string) => screen.getByRole("heading", { level: 1, name });

const UNREACHABLE_OWN = /Can't reach bondery\.example\.com/u;

describe("sign in to the server of the build", () => {
  it("names no host, focuses the title and signs in with no address", async () => {
    const user = userEvent.setup();
    const { container, props } = render(view());
    expect(heading("Welcome to Bondery Bridge")).toHaveFocus();
    expect(container).not.toHaveTextContent(BUILD_SERVER_HOST);
    await user.click(button("Sign in to Bondery"));
    expect(props.onSignIn).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("offers Cancel while it checks, and returns focus to the primary button", async () => {
    const user = userEvent.setup();
    const { props, show } = render(view({ phase: "checking" }));
    await user.click(button("Cancel"));
    expect(props.onCancel).toHaveBeenCalledExactlyOnceWith();
    show(view());
    expect(button("Sign in to Bondery")).toHaveFocus();
  });

  it.each(["unreachable", "tls", "not_bondery"])("shows a toast for %s", async (errorCode) => {
    const { container } = render(view({ errorCode, phase: "error" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach Bondery.");
    expect(inPageAlert()).toBeNull();
    // Nothing comes above the button, so it does not move.
    expect(button("Sign in to Bondery").previousElementSibling).toBeNull();
    expect(container).not.toHaveTextContent(BUILD_SERVER_HOST);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(button("Sign in to Bondery")).toHaveFocus();
  });

  it("hides the toast on a second try and shows it again if that fails", async () => {
    const user = userEvent.setup();
    const failed = { errorCode: "unreachable", phase: "error" };
    const { show } = render(view(failed));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await user.click(button("Sign in to Bondery"));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    show(view({ phase: "checking" }));
    show(view(failed));
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach Bondery.");
  });

  it("offers the update when the app is too old", async () => {
    const user = userEvent.setup();
    const { props } = render(view({ errorCode: "app_too_old", phase: "error" }));
    expect(inPageAlert()).toHaveTextContent("Bondery needs a newer Bondery Bridge.");
    await user.click(button("Update Bondery Bridge"));
    expect(props.onUpdate).toHaveBeenCalledExactlyOnceWith();
  });
});

describe("sign in to your own server", () => {
  it("opens the form, submits with Enter and goes back with Escape", async () => {
    const user = userEvent.setup();
    const { props } = render(view());
    await user.click(button("Use your own server"));
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("");
    expect(button("Continue")).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Enter}");
    expect(props.onSignIn).not.toHaveBeenCalled();
    await user.type(field(), "bondery.example.com{Enter}");
    expect(props.onSignIn).toHaveBeenCalledExactlyOnceWith("bondery.example.com");
    await user.keyboard("{Escape}");
    expect(button("Use your own server")).toHaveFocus();
  });

  it("opens filled when the stored server is not the build's own", () => {
    render(ownView());
    expect(field()).toHaveValue(OWN);
    expect(field()).toHaveFocus();
  });

  it("keeps the text on an error at the field, and clears the error on a change", async () => {
    const user = userEvent.setup();
    render(ownView({ errorCode: "unreachable", phase: "error", typedAddress: "bondery.exmple" }));
    expect(field()).toHaveValue("bondery.exmple");
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAccessibleDescription(UNREACHABLE_OWN);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(field()).toHaveFocus();
    await user.type(field(), "x");
    expect(field()).toHaveValue("bondery.exmplex");
    expect(field()).not.toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveFocus();
  });

  it("locks the field and says what it checks", () => {
    render(ownView({ phase: "checking", typedAddress: OWN }));
    expect(field()).toHaveAttribute("readonly");
    expect(screen.getByRole("status")).toHaveTextContent("Checking bondery.example.com…");
    expect(button("Cancel")).toBeInTheDocument();
  });
});

describe("waiting for the browser", () => {
  const waiting = view({ phase: "waiting", signInUrl: `https://${BUILD_SERVER_HOST}/sign-in` });

  it("has no filled button and a line for the copied link", async () => {
    const user = userEvent.setup();
    const { props } = render(waiting, { copied: true });
    expect(heading("Continue in your browser")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Link copied.");
    expect(button("Open browser again")).toHaveAttribute("data-variant", "default");
    await user.click(button("Copy sign-in link"));
    expect(props.onCopyLink).toHaveBeenCalledExactlyOnceWith();
  });

  it("offers the link when no browser opened", async () => {
    render({ ...waiting, errorCode: "browser" });
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't open your browser");
    expect(inPageAlert()).toBeNull();
    expect(button("Copy sign-in link")).toBeInTheDocument();
  });

  it("returns to the flow that started, on its primary button", async () => {
    const user = userEvent.setup();
    const { show } = render(ownView({ phase: "waiting", typedAddress: OWN }));
    await user.click(button("Cancel"));
    show(ownView({ typedAddress: OWN }));
    expect(button("Continue")).toHaveFocus();
  });
});

describe("move to Applications", () => {
  it("comes before sign-in and can be passed", async () => {
    const user = userEvent.setup();
    const { props } = render(view({ needsMove: true, showMoveStep: true }));
    expect(heading("Move Bondery Bridge to Applications")).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Sign in to Bondery" })).not.toBeInTheDocument();
    await user.click(button("Quit and open Applications"));
    expect(props.onOpenApplications).toHaveBeenCalledExactlyOnceWith();
    await user.click(button("Continue without moving"));
    expect(props.onContinueWithoutMove).toHaveBeenCalledExactlyOnceWith();
  });
});

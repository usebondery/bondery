import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WelcomeView } from "../../lib/ipc";
import { renderWindow, windowProviders } from "../../test/render";
import { WelcomePanel } from "./WelcomePanel";

function view(overrides: Partial<WelcomeView> = {}): WelcomeView {
  return {
    defaultServer: true,
    errorCode: null,
    host: "usebondery.com",
    needsMove: false,
    phase: "idle",
    serverAddress: "https://usebondery.com",
    showMoveStep: false,
    signInUrl: null,
    ...overrides,
  };
}

function handlers() {
  return {
    onCancel: vi.fn(),
    onContinueWithoutMove: vi.fn(),
    onCopyLink: vi.fn(),
    onOpenApplications: vi.fn(),
    onOpenBrowser: vi.fn(),
    onSignIn: vi.fn(),
    onTryAgain: vi.fn(),
    onUpdate: vi.fn(),
  };
}

describe("welcome panel", () => {
  it("focuses the heading and offers sign-in", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(<WelcomePanel copied={false} view={view()} {...props} />);

    expect(screen.getByRole("heading", { name: "Welcome to Bondery Bridge" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Sign in to Bondery" }));
    expect(props.onSignIn).toHaveBeenCalledWith(null);
  });

  it("shows the Move to Applications step before sign-in", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(
      <WelcomePanel
        copied={false}
        view={view({ needsMove: true, showMoveStep: true })}
        {...props}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Move Bondery Bridge to Applications" }),
    ).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Sign in to Bondery" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open Applications folder" }));
    expect(props.onOpenApplications).toHaveBeenCalledWith();
    await user.click(screen.getByRole("button", { name: "Continue without moving" }));
    expect(props.onContinueWithoutMove).toHaveBeenCalledWith();
  });

  it("hides the Move step after the user continues without moving", () => {
    renderWindow(
      <WelcomePanel
        copied={false}
        view={view({ needsMove: true, showMoveStep: false })}
        {...handlers()}
      />,
    );
    expect(screen.getByRole("heading", { name: "Welcome to Bondery Bridge" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in to Bondery" })).toBeInTheDocument();
  });

  it("submits a server address with Enter", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(<WelcomePanel copied={false} view={view()} {...props} />);
    await user.click(screen.getByRole("button", { name: "Use a different server" }));
    const field = screen.getByRole("textbox", { name: "Server address" });
    await user.type(field, "bondery.example.com{Enter}");
    expect(props.onSignIn).toHaveBeenCalledWith("bondery.example.com");
  });

  it("shows the checking and waiting states", async () => {
    const user = userEvent.setup();
    const props = handlers();
    const { rerender } = renderWindow(
      <WelcomePanel copied={false} view={view({ phase: "checking" })} {...props} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Checking usebondery.com…");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(props.onCancel).toHaveBeenCalledWith();

    rerender(
      windowProviders(
        <WelcomePanel
          copied={true}
          view={view({ phase: "waiting", signInUrl: "https://usebondery.com/sign-in" })}
          {...props}
        />,
      ),
    );
    expect(screen.getByText("We opened usebondery.com", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Link copied. Paste it into your browser.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open browser again" }));
    expect(props.onOpenBrowser).toHaveBeenCalledWith();
  });
});

describe("welcome errors", () => {
  it("maps each sign-in error", () => {
    const cases: [string, string][] = [
      ["unreachable", "Can't reach usebondery.com"],
      ["not_bondery", "isn't a Bondery server"],
      ["server_too_old", "older Bondery"],
      ["tls", "can't confirm"],
      ["http", "https://"],
      ["denied", "cancelled sign-in"],
      ["timeout", "took too long"],
      ["browser", "couldn't open your browser"],
      ["in_progress", "still finishing sign-in"],
      ["exchange_failed", "didn't finish"],
    ];
    for (const [code, snippet] of cases) {
      const { unmount } = renderWindow(
        <WelcomePanel
          copied={false}
          view={view({ errorCode: code, phase: "error" })}
          {...handlers()}
        />,
      );
      expect(screen.getByRole("status")).toHaveTextContent(snippet);
      unmount();
    }
  });

  it("offers an update when the app is too old", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(
      <WelcomePanel
        copied={false}
        view={view({ errorCode: "app_too_old", phase: "error" })}
        {...props}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("needs a newer Bondery Bridge");
    await user.click(screen.getByRole("button", { name: "Update Bondery Bridge" }));
    expect(props.onUpdate).toHaveBeenCalledWith();
  });
});

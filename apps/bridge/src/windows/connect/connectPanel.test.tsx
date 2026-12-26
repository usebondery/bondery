import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWindow } from "../../test/render";
import { ConnectPanel, type ConnectPhase } from "./ConnectPanel";

function renderPhase(phase: ConnectPhase, extra: Record<string, unknown> = {}) {
  const props = {
    onCancel: vi.fn(),
    onConnectHere: vi.fn(),
    onContinue: vi.fn(),
    onDone: vi.fn(),
    onNotNow: vi.fn(),
    onSetPassword: vi.fn(),
    onShowWindow: vi.fn(),
    onStay: vi.fn(),
    onSwitch: vi.fn(),
  };
  renderWindow(
    <ConnectPanel
      name="Ada Lovelace"
      phase={phase}
      statusLine="LinkedIn: synced today at 02:14 · 3 added"
      {...props}
      {...extra}
    />,
  );
  return props;
}

const RISK = /don't allow automated tools/u;

describe("connect panel", () => {
  it("shows the consent copy and keeps the legal note out of the UI", async () => {
    const user = userEvent.setup();
    const props = renderPhase("disclosure");
    expect(screen.getByRole("heading", { name: "Connect LinkedIn" })).toHaveFocus();
    expect(
      screen.getByText("LinkedIn's rules don't allow automated tools", { exact: false }),
    ).toBeInTheDocument();
    expect(screen.queryByText("pending legal review", { exact: false })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue to LinkedIn" }));
    expect(props.onContinue).toHaveBeenCalledWith();
    await user.click(screen.getByRole("button", { name: "Not now" }));
    expect(props.onNotNow).toHaveBeenCalledWith();
  });

  it("keeps the risk in the footer, tied to Continue", () => {
    renderPhase("disclosure");
    const risk = screen.getByText("LinkedIn's rules don't allow automated tools", { exact: false });
    const next = screen.getByRole("button", { name: "Continue to LinkedIn" });
    expect(next).toHaveAccessibleDescription(RISK);
    // Outside the frame the footer is drawn in place: it holds the risk and both choices.
    expect(risk.closest("div.mantine-Alert-root")?.parentElement).toContainElement(next);
  });

  it("shows the waiting state", async () => {
    const user = userEvent.setup();
    const props = renderPhase("waiting");
    expect(
      screen.getByText("Sign in to LinkedIn in the other window", {
        exact: false,
        ignore: '[role="status"]',
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show LinkedIn window" }));
    expect(props.onShowWindow).toHaveBeenCalledWith();
  });

  it("shows the disclosure again, with a toast, after the window closed", async () => {
    const user = userEvent.setup();
    const props = renderPhase("closed");
    expect(await screen.findByText("LinkedIn didn't connect", { exact: false })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Continue to LinkedIn" }));
    expect(props.onContinue).toHaveBeenCalledWith();
    await waitFor(() =>
      expect(
        screen.queryByText("LinkedIn didn't connect", { exact: false }),
      ).not.toBeInTheDocument(),
    );
  });

  it("shows a different LinkedIn account", async () => {
    const user = userEvent.setup();
    const props = renderPhase("wrong_account", {
      newName: "Grace Hopper",
      oldName: "Ada Lovelace",
    });
    expect(screen.getByRole("heading", { name: "Different LinkedIn account" })).toBeInTheDocument();
    expect(screen.getByText("You signed in as Grace Hopper", { exact: false })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Switch to Grace Hopper" }));
    expect(props.onSwitch).toHaveBeenCalledWith();
    await user.click(screen.getByRole("button", { name: "Sign in as Ada Lovelace" }));
    expect(props.onStay).toHaveBeenCalledWith();
  });

  it("asks before connecting on a second computer", async () => {
    const user = userEvent.setup();
    const props = renderPhase("elsewhere", { computer: "Studio" });
    expect(
      screen.getByText("LinkedIn already syncs on Studio", { exact: false }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Not now" }));
    expect(props.onNotNow).toHaveBeenCalledWith();
    await user.click(screen.getByRole("button", { name: "Connect here too" }));
    expect(props.onConnectHere).toHaveBeenCalledWith();
  });
});

describe("connect actions", () => {
  it.each<[ConnectPhase, string]>([
    ["disclosure", "Continue to LinkedIn"],
    ["waiting", "Show LinkedIn window"],
    ["closed", "Continue to LinkedIn"],
    ["wrong_account", "Sign in as Ada Lovelace"],
    ["elsewhere", "Not now"],
    ["connected", "Done"],
  ])("has one primary button in %s", (phase, primary) => {
    renderPhase(phase, { newName: "Grace Hopper", oldName: "Ada Lovelace" });
    const filled = screen
      .getAllByRole("button")
      .filter((button) => button.classList.contains("mantine-Button-root"))
      .filter((button) => !["default", "subtle"].includes(button.dataset["variant"] ?? "filled"));
    // While LinkedIn has its own window, the action is not here, so nothing is filled.
    expect(filled.map((button) => button.textContent)).toEqual(
      phase === "waiting" ? [] : [primary],
    );
  });

  it("shows a real connection without asking to connect again", () => {
    renderPhase("connected");
    expect(screen.getByText("LinkedIn: synced today at 02:14 · 3 added")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue to LinkedIn" })).not.toBeInTheDocument();
  });
});

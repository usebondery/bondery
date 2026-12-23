import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWindow } from "../../test/render";
import { ConnectPanel, type ConnectPhase } from "./ConnectPanel";

function renderPhase(phase: ConnectPhase, extra: Record<string, unknown> = {}) {
  const props = {
    onCancel: vi.fn(),
    onConnectHere: vi.fn(),
    onContinue: vi.fn(),
    onNotNow: vi.fn(),
    onSetPassword: vi.fn(),
    onShowWindow: vi.fn(),
    onStay: vi.fn(),
    onSwitch: vi.fn(),
    onTryAgain: vi.fn(),
  };
  renderWindow(
    <ConnectPanel
      host="usebondery.com"
      name="Ada Lovelace"
      phase={phase}
      statusLine="LinkedIn: synced today at 02:14 · 3 added"
      {...props}
      {...extra}
    />,
  );
  return props;
}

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

  it("shows the waiting state", async () => {
    const user = userEvent.setup();
    const props = renderPhase("waiting");
    expect(
      screen.getByText("Sign in to LinkedIn in the other window", { exact: false }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show LinkedIn window" }));
    expect(props.onShowWindow).toHaveBeenCalledWith();
  });

  it("shows the closed state", async () => {
    const user = userEvent.setup();
    const props = renderPhase("closed");
    expect(screen.getByText("LinkedIn isn't connected", { exact: false })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(props.onTryAgain).toHaveBeenCalledWith();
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

  it("shows a real connection without asking to connect again", () => {
    renderPhase("connected");
    expect(screen.getByText("LinkedIn: synced today at 02:14 · 3 added")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue to LinkedIn" })).not.toBeInTheDocument();
  });
});

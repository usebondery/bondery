import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWindow } from "../../test/render";
import { DonePanel } from "./DonePanel";

function renderDone(platform: string) {
  const props = {
    onAttention: vi.fn(),
    onDone: vi.fn(),
    onImport: vi.fn(),
    onStartAtLogin: vi.fn(),
  };
  renderWindow(
    <DonePanel
      attention={true}
      name="Ada Lovelace"
      platform={platform}
      startAtLogin={true}
      {...props}
    />,
  );
  return props;
}

describe("done panel", () => {
  it("focuses the heading and describes the menu bar on macOS", async () => {
    const user = userEvent.setup();
    const props = renderDone("macos");
    expect(screen.getByRole("heading", { name: "You're all set" })).toHaveFocus();
    expect(screen.getByText("Connected as Ada Lovelace", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("menu bar", { exact: false })).toBeInTheDocument();
    await user.click(
      screen.getByRole("checkbox", { name: "Tell me when something needs my attention" }),
    );
    expect(props.onAttention).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(props.onDone).toHaveBeenCalledWith();
  });

  it("describes the notification area on Windows", () => {
    renderDone("windows");
    expect(screen.getByText("notification area", { exact: false })).toBeInTheDocument();
  });
});

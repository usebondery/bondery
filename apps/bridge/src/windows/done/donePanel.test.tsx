import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWindow } from "../../test/render";
import { DonePanel } from "./DonePanel";

function renderDone(platform: string) {
  const props = {
    onAttention: vi.fn().mockResolvedValue(null),
    onDone: vi.fn(),
    onImport: vi.fn(),
    onStartAtLogin: vi.fn().mockResolvedValue(null),
    reload: vi.fn().mockResolvedValue(undefined),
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
      screen.getByRole("switch", { name: "Notify me when something needs attention" }),
    );
    expect(props.onAttention).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(props.onDone).toHaveBeenCalledWith();
  });

  it("describes the notification area on Windows", () => {
    renderDone("windows");
    expect(screen.getByText("notification area", { exact: false })).toBeInTheDocument();
  });

  it("puts a switch back and says so when the change is not saved", async () => {
    const user = userEvent.setup();
    const props = renderDone("windows");
    props.onStartAtLogin.mockRejectedValue(new Error("not saved"));
    const toggle = screen.getByRole("switch", { name: "Start Bondery Bridge when I log in" });
    await user.click(toggle);
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work.");
    expect(toggle).toBeChecked();
  });

  it("opens the import from the whole row", async () => {
    const user = userEvent.setup();
    const props = renderDone("windows");
    await user.click(screen.getByRole("button", { name: "Import existing connections" }));
    expect(props.onImport).toHaveBeenCalledExactlyOnceWith();
  });
});

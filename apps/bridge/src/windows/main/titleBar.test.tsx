import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as ipc from "../../lib/ipc";
import { renderWindow } from "../../test/render";
import { TitleBar } from "./TitleBar";

vi.mock("../../lib/ipc");

let resized: () => void = () => undefined;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(ipc.isWindowMaximized).mockResolvedValue(false);
  vi.mocked(ipc.windowControl).mockResolvedValue();
  vi.mocked(ipc.onWindowResized).mockImplementation(async (handler) => {
    resized = handler;
    return () => undefined;
  });
});

describe("title bar", () => {
  it("labels the maximise button by the window state", async () => {
    const user = userEvent.setup();
    renderWindow(<TitleBar platform="windows" sidebar />);
    await user.click(screen.getByRole("button", { name: "Maximize" }));
    expect(ipc.windowControl).toHaveBeenCalledExactlyOnceWith("toggle_maximize");
    vi.mocked(ipc.isWindowMaximized).mockResolvedValue(true);
    await act(async () => resized());
    expect(screen.getByRole("button", { name: "Restore" })).toBeInTheDocument();
  });

  it("keeps the window buttons out of the tab order", () => {
    renderWindow(<TitleBar platform="windows" sidebar={false} />);
    for (const name of ["Minimize", "Maximize", "Close"]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute("tabindex", "-1");
    }
  });

  it("leaves the buttons to macOS and marks the drag region", () => {
    renderWindow(<TitleBar platform="macos" sidebar={false} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("banner")).toHaveAttribute("data-tauri-drag-region");
  });
});

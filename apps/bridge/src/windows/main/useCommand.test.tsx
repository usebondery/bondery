import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWindow } from "../../test/render";
import { useCommand } from "./useCommand";

const LABEL = "Run";

function Button({ command }: { command: () => Promise<unknown> }) {
  const run = useCommand();
  return (
    <button onClick={() => run(command)} type="button">
      {LABEL}
    </button>
  );
}

describe("a command to Rust", () => {
  it("says in a toast when it did not work", async () => {
    const user = userEvent.setup();
    const command = vi.fn().mockRejectedValue(new Error("no"));
    renderWindow(<Button command={command} />);
    await user.click(screen.getByRole("button", { name: LABEL }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work. Try again.");
  });
});

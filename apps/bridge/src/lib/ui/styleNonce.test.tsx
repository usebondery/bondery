import { Modal } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { AppProviders } from "./AppProviders";
import { shareStyleNonce } from "./styleNonce";

const NONCE = "123456789";
const TEXT = "Text";

beforeEach(() => {
  const tag = document.createElement("style");
  tag.id = "style-nonce";
  tag.nonce = NONCE;
  document.head.append(tag);
  shareStyleNonce();
});

afterEach(() => {
  document.querySelector("#style-nonce")?.remove();
});

it("puts the nonce of the page on every style tag, the scroll lock included", async () => {
  render(
    <AppProviders>
      <Modal onClose={() => undefined} opened title="Sign out">
        {TEXT}
      </Modal>
    </AppProviders>,
  );
  await screen.findByText(TEXT);

  const tags = [...document.querySelectorAll("style")];
  const missing = tags.filter((tag) => (tag.nonce || tag.getAttribute("nonce")) !== NONCE);

  expect(tags.some((tag) => tag.textContent?.includes("data-scroll-locked"))).toBe(true);
  expect(tags.some((tag) => tag.textContent?.includes("--mantine-"))).toBe(true);
  expect(missing.map((tag) => tag.outerHTML.slice(0, 120))).toEqual([]);
});

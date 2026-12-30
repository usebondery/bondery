# Log in and confirm

Rules for the pages where a person proves who they are: `/login`, `/oauth/login` and `/confirm` in `apps/webapp`.

**When to read:** changing the order, the look or the text of the sign-in methods.

---

## Rules

1. **The order of the methods never changes.** It is LinkedIn, GitHub, passkey, email, for each person and on each visit. Do not move the last used method to the top.

   **Why:** the last used method comes from a cookie. After a person clears cookies, or opens another browser, the page cannot know it. If the order depended on it, the button would then be in a different place from the one they remember.

2. **Style marks the last used method, not position.** Only that button is filled, in its own color: LinkedIn blue, GitHub black, passkey gray, email in the primary color. The other buttons are outlined. When the last used method is not known, all buttons are filled in their own color and no button has a badge.

3. **The "Last used" badge is inside the button, at its end** (`rightSection`). It does not hang over a corner.

4. **Icons share one start line, and labels share one start line.** A button does not center its own content.

5. **The title and the description start at the same edge as the buttons.** Only the large picture in the brand panel is centered. It is a two-tint drawing from `packages/branding/src/assets/sign-in` on a glass tile.

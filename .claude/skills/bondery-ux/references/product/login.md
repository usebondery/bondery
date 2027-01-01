# Log in and confirm

Rules for the pages where a person proves who they are: `/login`, `/oauth/login` and `/confirm` in `apps/webapp`.

**When to read:** changing the order, the look or the text of the sign-in methods.

---

## Rules

1. **The order of the methods never changes.** It is LinkedIn, GitHub, passkey, email, for each person and on each visit. Do not move the last used method to the top.

   **Why:** the last used method comes from a cookie. After a person clears cookies, or opens another browser, the page cannot know it. If the order depended on it, the button would then be in a different place from the one they remember.

2. **Style marks the last used method, not position.** Only that button is filled, in its own color: LinkedIn blue, GitHub black (in both themes), passkey gray, email in the primary color. The other buttons are outlined. When the last used method is not known, all buttons are filled in their own color and no button has a badge.

3. **The "Last used" badge is inside the button, at its end** (`rightSection`). It does not hang over a corner.

4. **Icons share one start line, and labels share one start line.** A button does not center its own content.

5. **The title and the description start at the same edge as the buttons.** Only the large picture in the brand panel is centered. It is a two-tint drawing from `packages/branding/src/assets/sign-in` on a glass tile.

6. **An account is a card.** Where a page is about one account (`/confirm`), show `AccountCard` with the photo, the name and the email. Do not put the email in the sentence.

7. **On a phone, a decision sits at the bottom.** Approve and Deny are pills at the bottom edge, as in a sheet (`ButtonStack isPhoneFooter`). Keep the buttons below the text when the step has a keyboard, or when the step before it had its buttons there, so that they do not jump.

8. **An app logo comes from the host of the `client_id`** (`resolveOAuthClientApp`). An app chooses its own name and logo, so never pick a brand from those. An unknown app gets the star.

9. **The connect pages show two tiles and a line** (`ConnectArt`): the app, Bondery, and what happens between them. Dots run while they connect. The line closes and the middle becomes a green check, or a red cross.

10. **After Approve, the page always says that it worked.** When the browser goes back to the app, the result shows for 1.4 seconds first. When the app is outside the browser (`cursor://`), the page stays and tells the person to go back.

## Goodbye page

After a person deletes their account they land on `/goodbye`, not on the login form. It uses the same shell: a name tag that loses its name, a title, one sentence and **Back to login**.

- Say what is gone, and say thank you. Do not ask for a reason and do not try to win the person back.
- Every browser that is still signed in to the deleted account goes there too, not to login. The API says `account_deleted` for as long as its access token is valid (see `bondery-api`, Session teardown). A browser whose token has expired, or another tab of the browser that deleted the account, goes to login.
- Open it only after the deletion worked. A failed deletion stays in Settings with an error.
- The email about the deletion has the same empty name tag as its icon.

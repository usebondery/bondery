/**
 * Props for the one `<Notifications />` host of each web app, so the webapp and the website show
 * notifications the same way.
 *
 * - `layout: "stacked"` folds several open notifications into a pile. The user sees at a glance
 *   that more than one needs attention, and expands the pile to read them.
 * - `limit: 3` shows at most three at once and queues the rest, so a burst never covers the page.
 *   The rule of three is in the UX reference named in `@see`.
 * - `withAutoCloseProgress` draws a line that runs out as a notification closes. A notification
 *   that closes by itself shows its countdown, so the user expects it to go and does not think it
 *   vanished. A notification with `autoClose: false` has no countdown and no line.
 *
 * @see .agents/skills/bondery-ux/references/common/feedback-and-confirmations.md
 */
export const BONDERY_NOTIFICATIONS_PROPS = {
  autoClose: 6000,
  layout: "stacked",
  limit: 3,
  position: "top-center",
  withAutoCloseProgress: true,
} as const;

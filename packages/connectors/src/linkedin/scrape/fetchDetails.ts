/**
 * LinkedIn Voyager fetchers. `fetchVoyagerProfile` sends the profile requests once per scrape
 * (see `voyagerProfile.ts` for the request plan). The work history and education fetchers read
 * that shared result, and send a follow-up only for what it left out. They return `[]` when
 * every source is empty, so the caller falls back to SDUI DOM scraping.
 *
 * Isolated-world `fetch` is extension-origin (`chrome-extension://…`), not the
 * LinkedIn page. `credentials: "same-origin"` therefore omits `li_at` /
 * `JSESSIONID` and Voyager returns empty. Use `include` so host_permissions
 * send the page session cookies.
 */

export { fetchFullEducation } from "#linkedin/scrape/fetchDetails/educationFetch.js";
export { fetchVoyagerProfile } from "#linkedin/scrape/fetchDetails/voyagerProfile.js";
export { fetchFullWorkHistory } from "#linkedin/scrape/fetchDetails/workHistoryFetch.js";

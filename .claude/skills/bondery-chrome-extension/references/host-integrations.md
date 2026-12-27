# Host integrations

Threat model (spoofable `postMessage`, MAIN-world privilege): [integrations-and-clients.md](../../bondery-security/references/integrations-and-clients.md). This file is how the integrations are built.

## Shadow DOM

LinkedIn and Instagram content scripts set `cssInjectionMode: "ui"`. UI mounts through `lib/ui/renderInShadowRoot.tsx` (`createShadowRootUi`).

WXT rewrites `:root` → `:host` in bundled CSS. Mantine must match:

- `cssVariablesSelector=":host"`
- `getRootElement={() => shadowHost}` so `data-mantine-color-scheme` is on the host

Popup and welcome are not in a shadow root — they import Mantine CSS at their own entrypoints. Do not copy `:host` there.

## LinkedIn

Entrypoint: `entrypoints/linkedin.content/index.tsx`. Matches `https://www.linkedin.com/*`, `https://linkedin.com/*`, `https://*.linkedin.com/*`. `runAt: "document_start"`.

**Scrape** (`@bondery/connectors/linkedin`, `packages/connectors/src/linkedin/scrape/scrapeProfile.ts`; the extension adds the profile cache and in-flight dedupe in `features/linkedin/profileScraper.ts`): Voyager is primary, on one request plan (`fetchDetails/voyagerProfile.ts`): `identity/dash/profiles` with the full-profile decoration is the single enrichment request and carries identity, About/`summary`, location, positions, educations and most logos. `graphql` runs only when both the bio and the location are missing (it never carries a bio). `profilePositions` runs only when the response inlined no position. Logo and school-name lookups run only for entries the response left without one. There is no `profileEducations` request. A profile costs 1 request when everything is inlined (measured, plan section 2.6). SDUI/DOM is fallback (`extractSduiWorkHistory`, `extractSduiEducation`, `extractSduiIdentity`, `extractSduiBio`). Do not use the vanity handle as `firstName`. Isolated-world `fetch` is `chrome-extension://…` origin — Voyager must use `credentials: "include"` (not `same-origin`) so `host_permissions` send `li_at` / `JSESSIONID`.

**Connector host and selectors:** `@bondery/connectors` reaches the page, the network and the clock only through a `LinkedInHost` (`transport/types.ts`). The extension creates one live host per content-script instance in `features/linkedin/host.ts` (`createLiveLinkedInHost(window, …)`) and passes it to `scrapeLinkedInProfile(host, handle)`. Only `transport/live.ts` touches `window`. Every CSS selector string lives in the network's one `selectors.ts` (`packages/connectors/src/linkedin/scrape/selectors.ts`, `packages/connectors/src/instagram/selectors.ts`) with an id and a kind (`stable`, `test-hook`, `risky`); `pnpm run check:connector-selectors` fails on a selector anywhere else and on a network folder that does not hold exactly one `selectors.ts`. The golden tests in `scrapeProfile.golden.test.ts` pin the sorted Voyager request list, the order of dependent requests, and the merged profile; keep them green through a refactor.

**Button:** delayed inject (1.5s, retry 3s) so the action bar exists. SPA: poll `location.href` every 500ms, `clearStaleButtonIfNeeded`, re-inject after 1s. `MutationObserver` on `document.body` waits for `button.artdeco-button` or `data-control-name="message"` (locale-safe; do not rely on English `aria-label^='Message'` alone).

**Open in Bondery** (`LinkedInButton`): scrape then `ADD_PERSON_REQUEST`. If the contact already exists, opens `${config.appUrl}${WEBAPP_ROUTES.PERSON}/:id`.

**Auto-enrich** (`autoEnrich.ts`): same scrape as Open in Bondery. Background tabs often have no Message button; wait for SDUI topcard + Voyager URN instead. Compare handles with NFC + `/in/{vanity}` path extraction so unicode slugs and extra path segments still match. **Never poll with `requestAnimationFrame`** — Chrome pauses rAF in inactive tabs, so the timeout never runs and enrich hangs. Use `pollUntil` (`setTimeout` / `setInterval`).

## Instagram

Entrypoint: `entrypoints/instagram.content/index.tsx`. Injects MAIN-world interceptor via `injectScript("/instagram-interceptor.js", { keepInDom: true })` at `document_start`. The unlisted script is `entrypoints/instagram-interceptor.ts` (`defineUnlistedScript` → `installInstagramNetworkInterceptor(window, onMeta, extLog)` from `@bondery/connectors/instagram`). Manifest lists it under `web_accessible_resources` for Instagram matches.

The interceptor (package code) patches `fetch`/`XHR` once per window and looks for GraphQL `PolarisProfilePageContentQuery`. The extension owns the transport: the `onMeta` callback in `features/instagram/intercept/networkMessage.ts` `postMessage`s `BONDERY_IG_NETWORK_META` with source `bondery-instagram-network-interceptor`. The isolated-world content script validates it with `parseNetworkMetaPayload` into `lastInterceptedProfileMeta`. That channel is **privileged and spoofable** — implement the intercept here; do not “harden” it in this skill (security owns the threat model).

One function, `readInstagramProfile(document, username, meta)`, reads the profile for both the button and `GET_SCRAPED_PROFILE`: network meta first, then the DOM. The extension keeps no Instagram extractor. Every Instagram CSS selector lives in `packages/connectors/src/instagram/selectors.ts` (same ids and kinds as LinkedIn; the photo selector is `locale-dependent`). Only the mount-point selector (`.x14vqqas`) stays in the content script, because it places UI and reads no data. Keep the `@bondery/connectors/instagram` import light in the MAIN-world script: a barrel import from `@bondery/helpers` there once added 230 KB.

SPA URL polling and MutationObserver mirror LinkedIn. Button custom element: `bondery-instagram`.

## Webapp bridge

Entrypoint: `entrypoints/webapp.content/index.tsx`. **Matches always include:** `https://app.usebondery.com/*`, `http://localhost/*`, `http://127.0.0.1/*`. Staging and custom domains never get this script unless those strings change (or the baked webapp origin is added for non-production flavor).

`features/webapp-bridge/index.ts` translates page `postMessage` ↔ background `sendMessage`:

| Page → extension               | Extension → page                       |
| ------------------------------ | -------------------------------------- |
| `BONDERY_EXTENSION_PING`       | `BONDERY_EXTENSION_PONG` (+ `version`) |
| `BONDERY_AUTH_STATUS_REQUEST`  | `BONDERY_AUTH_STATUS_RESPONSE`         |
| `BONDERY_ENRICH_REQUEST`       | `BONDERY_ENRICH_RESULT`                |
| `BONDERY_OPEN_EXTENSIONS_PAGE` | `BONDERY_OPEN_EXTENSIONS_PAGE_ACK`     |

Webapp detector: `apps/webapp/src/lib/extension/detectBonderyChromeExtension.ts` (ping/pong, default 1200ms). Enrich calls `checkExtensionAuth` (ping first, then auth; missing ping is "not installed").

## Enrich from LinkedIn

Background `features/background/enrich.ts`:

1. Webapp → bridge → `ENRICH_PERSON_REQUEST`.
2. Background opens an **inactive** LinkedIn tab for `/in/{handle}/`.
3. Pending state in memory + `chrome.storage.session` key `pendingEnrich` (survives SW restart).
4. Alarms: **180s** scrape timeout (`3` min), keepalive every **0.4** min so the service worker does not sleep. Keepalive stays until **after** `POST /contacts/:id/enrich` returns (not only until scrape submit).
5. On tab complete (plus retries), `RUN_PENDING_ENRICH`. Content script asks `GET_ENRICH_CONTEXT`, scrapes the same way as Open in Bondery (Voyager company/school logos and About/summary), `SUBMIT_ENRICH_DATA`.
6. Background calls `enrichPersonFromLinkedIn`. The API writes LinkedIn history **first**, then logos / photo / geocode. Then the LinkedIn tab closes and `ENRICH_PERSON_RESULT` is sent to the webapp tab.
7. The webapp waits **270s** for that result (`ENRICH_VIA_EXTENSION_TIMEOUT_MS`) so scrape + API logo uploads are not racing the same budget.

Requires a **LinkedIn session in the same Chrome profile**. A logged-out enrich tab will scrape a login wall.

## Facebook

`ScrapedProfileData.platform` and `findPersonBySocial` accept `"facebook"`. There is **no** `facebook.content` entrypoint and no host inject. Do not add a Facebook button because the union mentions it.

## Host-integrations checklist

- [ ] New host UI goes through `renderInShadowRoot` with `:host`
- [ ] LinkedIn inject stays locale-agnostic (control-name / artdeco, not English aria-label only)
- [ ] Instagram interceptor stays unlisted + `web_accessible_resources`; threat model reviewed in `bondery-security`
- [ ] Bridge matches still prod + localhost + 127.0.0.1 unless product explicitly expands them
- [ ] LinkedIn waits use `pollUntil` / timers, not `requestAnimationFrame` (background enrich tabs pause rAF)
- [ ] No Facebook content script “for completeness”

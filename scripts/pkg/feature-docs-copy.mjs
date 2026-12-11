/**
 * The prose the generated feature page adds to what the registry already says.
 *
 * The registry knows each feature's keys, switch, license entitlement and `whenOff` kind. It does
 * not know the name of the outside service or what an operator sees when the feature is off, so
 * that text lives here. `generate-feature-registry.mjs` fails when a registered feature has no
 * entry here, or when an entry here names a feature that no longer exists. A new feature
 * therefore cannot ship without a row on the page.
 *
 * Write in ASD-100: short sentences, active voice, one idea each. The docs under `docs/deploy/`
 * use that register.
 */

/** @type {Record<string, { label: string, service: string, summary: string, whenOff: string }>} */
export const FEATURE_DOCS_COPY = {
  "address-lookup": {
    label: "Address lookup",
    service: "Mapy.com",
    summary: "Address suggestions, geocoding and timezone lookup from an address.",
    whenOff:
      "Address fields stay plain text inputs. Suggestions and timezone lookup stop. Imports save contacts without coordinates. Place search on the map page is hidden. The map still draws every contact that has coordinates.",
  },
  "ai-chat": {
    label: "AI chat",
    service: "Anthropic",
    summary: "The chat assistant in the webapp.",
    whenOff:
      "The webapp hides the chat page and every chat entry point. The chat routes answer 404. MCP stays available, because it runs on the caller's own agent.",
  },
  analytics: {
    label: "Analytics",
    service: "PostHog",
    summary: "Product analytics, error tracking and log shipping.",
    whenOff:
      "The API and the webapp send no events, no errors and no logs to PostHog. Nothing else changes.",
  },
  "auth-github": {
    label: "Sign in with GitHub",
    service: "GitHub",
    summary: "The GitHub button on the sign-in page, and linking a GitHub account in Settings.",
    whenOff:
      "The sign-in page and Settings show no GitHub button. The social sign-in and link routes refuse GitHub with 404. Email sign-in and the other providers are unaffected.",
  },
  "auth-linkedin": {
    label: "Sign in with LinkedIn",
    service: "LinkedIn",
    summary: "The LinkedIn button on the sign-in page, and linking a LinkedIn account in Settings.",
    whenOff:
      "The sign-in page and Settings show no LinkedIn button. The social sign-in and link routes refuse LinkedIn with 404. Email sign-in and the other providers are unaffected.",
  },
  billing: {
    label: "Billing",
    service: "Stripe",
    summary: "Paid plans, checkout and the billing portal.",
    whenOff:
      "The webapp hides the plan page, checkout and the billing portal. The checkout, portal and sync routes answer 404. No limit applies to AI messages. When the Stripe keys are real, webhooks keep recording changes to existing subscriptions.",
  },
  carddav: {
    label: "CardDAV sync",
    service: "None",
    summary:
      "Sync contacts with the address book app on a phone or a computer. This feature is on by default.",
    whenOff:
      "The webapp hides the device sync tile. The device routes under /me/carddav answer 404. The /dav/* routes and /.well-known/carddav are not mounted, so they answer 404. No sync job runs.",
  },
  "csp-reports": {
    label: "CSP violation reports",
    service: "PostHog",
    summary:
      "Browser reports of Content-Security-Policy violations, sent from the webapp and the website to the API. This feature is on by default.",
    whenOff:
      "The webapp and the website send no Reporting-Endpoints header. The /security/csp-report route answers 404. Nothing else changes. Without the analytics feature, the route accepts reports and drops them.",
  },
};

/** What each feature state means for an operator. Keyed by the state words of the wire type. */
export const FEATURE_STATE_DOCS_COPY = {
  available: "The feature works.",
  disabled: "The operator switched the feature off.",
  unconfigured: "A required variable is missing or holds a placeholder.",
  unlicensed: "The configuration is complete, but the license does not include the feature.",
};

/** What each `whenOff` kind means for the product. Keyed by the registry vocabulary. */
export const WHEN_OFF_DOCS_COPY = {
  degraded: "Degraded",
  hidden: "Hidden",
};

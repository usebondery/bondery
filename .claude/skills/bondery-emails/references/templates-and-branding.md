# Templates and branding

## Package structure

```text
packages/emails/
  src/
    shared/
      chrome.ts              # EmailChrome copy, preview clip (90 chars)
      EmailWrapper.tsx       # Header logo, icon, footer help / optional manage + legal
      EmailBody.tsx          # heading → description → contents → CTA → notes
      EmailCta.tsx           # Brand button only (no URL under the button)
      email-styles.ts
      interpolate-named-links.tsx
    fixtures/default-copy.ts # English preview defaults (keep in sync with en JSON)
    templates/
      account/               # Sign-in, welcome, account deleted
      billing/               # Subscriptions / trials
      internal/              # Ops-only (feedback)
      notifications/         # Client-triggered product mail + reminder digest
    index.ts                 # Barrel re-exports for apps/api
```

| Folder           | Meaning                                                       | Current templates                                       |
| ---------------- | ------------------------------------------------------------- | ------------------------------------------------------- |
| `account/`       | User account create, delete, authentication                   | `MagicLinkEmail`, `WelcomeEmail`, `AccountDeletedEmail` |
| `billing/`       | Subscriptions and billing                                     | `TrialEndingEmail`                                      |
| `internal/`      | Visible to the Bondery team, not the end user as the audience | `FeedbackEmail`                                         |
| `notifications/` | User-initiated (or scheduled product) mail from the apps      | `ShareContactEmail`, `ReminderDigestEmail`              |

Senders in `apps/api` import from the barrel:

```typescript
import { MagicLinkEmail } from "@bondery/emails";
```

Subpath imports (`@bondery/emails/templates/account/MagicLinkEmail`) exist for tooling; prefer the barrel so senders stay stable if a file moves within the same category.

Hash imports inside the package (`#templates/account/MagicLinkEmail.js`) must match the folder.

## EmailWrapper contract

Every template must wrap content in `packages/emails/src/shared/EmailWrapper.tsx`. Body copy goes through `EmailBody` (`heading` → `description` → contents → optional CTA → notes).

| Prop                     | Purpose                                                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preview`                | **Required.** Inbox snippet (React Email [`<Preview>`](https://react.email/docs/components/preview)) — complements subject, does not duplicate it. Keep **≤90 characters**; `EmailWrapper` clips with `clipEmailPreview`. |
| `title`                  | Document `<title>` — usually the send subject                                                                                                                                                                             |
| `lang` / `dir`           | Content locale (`en`, `cs`, `de`) and direction                                                                                                                                                                           |
| `chrome`                 | Localized header/footer strings (`EmailChrome` namespace)                                                                                                                                                                 |
| `websiteUrl`             | Marketing origin for logo, support, and docs links                                                                                                                                                                        |
| `icon`                   | **Required.** Name of the icon above the title, from `EMAIL_ICON_NAMES`. See [Icons](#icons).                                                                                                                             |
| `imageOrigin`            | Origin of the web app, which serves the logo and the icons. The API passes it through `emailDocumentProps`.                                                                                                               |
| `showHelp`               | Default `true`. Set `false` for internal ops mail (feedback) — help links are replaced by the internal note.                                                                                                              |
| `manageNotificationsUrl` | Settings URL for **configurable** product mail only (reminder digest). Omit everywhere else.                                                                                                                              |
| `showLegalEntity`        | Default `false`. Set `true` **only** for promotional/marketing mail (legal name + registered address from `LEGAL_ENTITY`).                                                                                                |
| `children`               | Email body                                                                                                                                                                                                                |

`EmailWrapper` provides:

- **Font:** Lexend (Google Fonts) + sans-serif fallback
- **Color:** Tailwind `brand` token from `BRAND_PRIMARY_COLOR` (`#a34bcb`)
- **Layout:** White page, 600px column, 36px horizontal padding (`px-9`); logo `mt-9` / `mb-9` (36px above and below)
- **Header:** Always centered logotype (`logotype.png`, 160×47), linked to the marketing origin. Never left-align.
- **Icon:** 88×88 px, centered, above the title.
- **Footer:** Help (support + docs) or internal note → optional “Manage these notifications” when `manageNotificationsUrl` is set → legal name and address **only** when `showLegalEntity` is true. See [email-types.md](./email-types.md).

Do **not** add a second logo, left-align the header, or paste legal identity into the template. Legal identity is wrapper-owned and off by default.

## EmailBody / EmailCta

| Slot          | Style                                           | Use for                                                                                                          |
| ------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `heading`     | 24px bold, **centered**                         | One H1; must not clone the CTA label                                                                             |
| `description` | 16px body, **left-aligned**                     | Context paragraph                                                                                                |
| `children`    | 16px body unless the block needs its own layout | Lists, fields, extra paragraphs (including a closing thank-you)                                                  |
| `cta`         | Full-width centered brand button ≥44px          | One primary action. `EmailCta` does **not** render the raw URL under the button. Never left-align a pill button. |
| `notes`       | 14px muted                                      | Why-receiving, expiry, “reply to reach …”                                                                        |

API senders pass chrome via `emailDocumentProps(lng, subject)` in `apps/api/src/lib/notifications/email-chrome.ts`.

## Styling rules

- Use React Email components (`Section`, `Heading`, `Text`, `Img`, `Link`).
- Tailwind via `<Tailwind>` with `pixelBasedPreset` is supported — **do not rely on Tailwind alone** for critical layout; many clients strip `<style>`.
- Prefer inline styles on elements that must survive client sanitization.
- Single column; min **16px** body text; notes **14px**; legal footer **12px**.
- Reuse tokens in `email-styles.ts` (`descriptionStyle`, `notesStyle`, `ctaButtonStyle`).

## Brand assets

Import from `@bondery/branding`:

- `BRAND_PRIMARY_COLOR` — accent color

Do not add one-off images or colors in templates. Legal identity lives in `@bondery/helpers` (`LEGAL_ENTITY`), not branding.

## Icons

Every email has one icon: a drawing on the purple glass tile of the login pages. It is decorative, so `alt=""`.

| Icon              | Email           | Drawing                                     |
| ----------------- | --------------- | ------------------------------------------- |
| `sign-in-link`    | Sign-in link    | A key with magic sparkles                   |
| `welcome`         | Welcome         | Two people and a heart                      |
| `reminder`        | Reminder digest | A bell with a heart                         |
| `shared-contact`  | Share contact   | A person who hands over a business card     |
| `trial-ending`    | Trial ending    | An hourglass                                |
| `account-deleted` | Account deleted | A name tag without the name                 |
| `feedback`        | Feedback        | A speech bubble with a star, rounded points |

To add one:

1. Draw `packages/branding/src/assets/email/<name>.svg` on a 96 px grid, without the tile. Use the light, tint and ink gradients of the other files, and round every corner and line end.
2. Run `pnpm --filter @bondery/branding run generate:email-images`. It adds the tile and writes `apps/webapp/public/images/email/<name>.png` in double size, and records it in `packages/branding/email-images.json`. Commit both.
3. Add the name to `EMAIL_ICON_NAMES` in `packages/emails/src/shared/chrome.ts` and pass it as `icon`.
4. Look at it at 88 px. The board is `pnpm run wireframe -- email-icons`.

The web app serves the images because it deploys together with the API, also on a self-hosted install. Every email image lives in `/images/email/` (`EMAIL_IMAGES_PATH`). Do not use another folder, a CDN or an inline image.

## Change an image that emails link to

A sent email holds no image. It holds a link to `{webapp origin}/images/email/<name>.png`, and the inbox loads the file each time. So a change to a file also changes the emails that people already have, and a renamed or deleted file leaves a broken image in them.

Choose the row before you touch a file:

| Change                                                                                                     | What to do                                                                                                  | Emails that people already have |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Fix a mistake or refresh the logo. The size, the shape and the meaning stay, so the layout does not change | Replace the file: `pnpm --filter @bondery/branding run generate:email-images --replace <name>.png`          | Show the new image              |
| A picture with a different meaning, size or shape                                                          | Add a new name, such as `welcome-2`, and use it in the template. Keep the old PNG and its SVG               | Keep the old image              |
| A full redesign, and old emails must keep their look                                                       | Add `/images/email/v2/`. Point `EMAIL_IMAGES_PATH` and `OUT_DIR` in the generator to it. Keep the old files | Keep the old images             |

- **Replace a file only when you know what old emails will look like with it.** Write that in the pull request. If you are not sure, add a new name.
- Never rename or delete a PNG, also when no template uses it any more.
- `pnpm run check:email-images` enforces this in `check:changed` and CI. It fails when a file differs from `email-images.json`, or when an entry of `main` is gone. Do not edit that list by hand.

## Product URLs

Pass origins from the API (`BONDERY_PUBLIC_WEBAPP_URL`, `BONDERY_PUBLIC_WEBSITE_URL`) via `emailDocumentProps`. Templates fall back to `https://usebondery.com` and `https://app.usebondery.com` for preview.

Help links: `{websiteUrl}/contact` and `{websiteUrl}/docs`. Digest manage-notifications: `{appOrigin}/app/settings`.

## i18n

Email copy lives in `packages/translations` under `platform/email/` (en / cs / de). Templates accept a `copy` prop; the API loads namespaces via `email-i18n.ts` and passes interpolated strings at send time.

Shared chrome copy: `EmailChrome` namespace. Per-email copy stays in each template namespace.

- Do **not** use `react-i18next` hooks in `@bondery/emails` — senders call templates as functions outside a React tree.
- Preview defaults: `packages/emails/src/fixtures/default-copy.ts` (English).
- Share contact body uses `ShareContactEmailBody` (distinct from mobile `ShareContactEmail` sheet namespace).

## Upstream reference

For generic React Email component patterns, see the upstream `email-best-practices` skill (`.agents/skills/email-best-practices/SKILL.md`).

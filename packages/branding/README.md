# @bondery/branding

Bondery branding assets and icons package.

## Usage

### Import the SVG icon

```typescript
import iconPath from "@bondery/branding/icon";
```

### In Node.js scripts

```javascript
const path = require("path");
const iconPath = path.join(require.resolve("@bondery/branding"), "../icon.svg");
```

## Assets

- `icon.svg` - Main Bondery icon (512x512)
- `/bimi.svg` on the website - The same icon as an SVG Tiny PS file with a square background, for the inbox logo (BIMI). `scripts/bimi-svg.ts` builds it from `icon.svg`. DNS record and rules: the `bondery-emails` skill, `references/deliverability.md`.

## Open Graph images (`@bondery/branding/og`)

Two layouts: **default** (`OgMarketing`) for home pages, **titled** (`OgTitled`) for pages with a specific title.

- `createOgImageResponse(element)` renders a card to a WebP `Response` (1200×630). The website and the webapp both call it. `OG_IMAGE_CONTENT_TYPE` and `OG_SIZE` are the matching `contentType` and `size` exports of an `opengraph-image` file.
- Titled cards truncate titles longer than **72 characters** (`OG_TITLE_MAX_LENGTH`). Keep titles short and front-load important words — see the blog writing guide.
- Default marketing cards use a tagline. The English default is `OG_DEFAULT_TAGLINE`.
- Fonts are files in `src/assets/fonts` (Lexend, Onest for Cyrillic, Noto Sans for Greek), loaded by `src/og/fonts.ts`. A render makes no network request. See `src/assets/fonts/README.md`.
- The build copies `src/assets/fonts` to `dist/assets/fonts` (`scripts/copy-brand-assets.mjs`). A new asset folder needs the same copy step.

Why it is built this way: `docs/adr/0040-og-images.mdx`. Steps to add a page or a locale: the `bondery-brand` skill, `references/og-images.md`.

## Brand marks (`src/assets/brands`)

Third-party marks show a platform or app next to a setup step. Each source SVG is plain vector markup. `pnpm run generate:brand-marks` renders them to `brandMarks.generated.ts`.

- `android.svg`: Android robot head, from dashboardicons.com (homarr-labs/dashboard-icons). Android and the Android logo are trademarks of Google LLC. Bondery is not affiliated with or endorsed by Google. One green fill reads on both themes.
- `thunderbird.svg`: Thunderbird logo, from dashboardicons.com (homarr-labs/dashboard-icons). Thunderbird is a trademark of the Mozilla Foundation. Bondery is not affiliated with or endorsed by Mozilla. The blue artwork reads on both themes.
- `discord.svg` and `reddit.svg`: the Discord and Reddit marks, from Simple Icons (CC0). They mark the community links in the root README. Discord is a trademark of Discord Inc. Reddit is a trademark of Reddit, Inc. Bondery is not affiliated with or endorsed by either.

Use a mark only to name the app or platform it stands for.

## Import source icons (`src/assets/brands`)

The import tiles in Settings → Sources show the contacts app each file comes from. `pnpm run generate:brand-icons` renders each source SVG to `brandIcons.generated.ts`.

- `samsung.svg`: the Samsung Contacts app icon (One UI 7), from Logopedia. Samsung is a trademark of Samsung Electronics. Bondery is not affiliated with or endorsed by Samsung. The artwork is unchanged. A browser extension had added Dark Reader attributes to the downloaded copy, and the `<symbol>` wrapper is a plain group now.
- `ios-contacts.svg`: the iOS Contacts app icon, from Wikimedia Commons (`Contacts iOS.svg`) by Chabe01, licensed CC BY-SA 4.0. The file is unchanged. iOS and iPhone are trademarks of Apple Inc. Bondery is not affiliated with or endorsed by Apple.
- `instagram.svg`: the Instagram app icon, from dashboardicons.com (homarr-labs/dashboard-icons). Instagram is a trademark of Meta Platforms, Inc. Bondery is not affiliated with or endorsed by Meta.
- `linkedin-app.svg`: the LinkedIn app icon, from selfh.st/icons, licensed CC BY 4.0 (Icons by selfh.st/icons). `linkedin.svg` is the glyph tile used for connected accounts; `linkedinapp` is this app icon, used by the LinkedIn import tile. LinkedIn is a trademark of LinkedIn Corporation. Bondery is not affiliated with or endorsed by LinkedIn.
- `microsoft-outlook.svg`: the Microsoft Outlook app icon, from dashboardicons.com (homarr-labs/dashboard-icons). Microsoft and Outlook are trademarks of the Microsoft group of companies. Bondery is not affiliated with or endorsed by Microsoft. The artwork is unchanged.
- `seznam.svg`: the Seznam.cz mark, from dashboardicons.com (homarr-labs/dashboard-icons). Seznam is a trademark of Seznam.cz, a.s. Bondery is not affiliated with or endorsed by Seznam.cz. The artwork is unchanged.

Use an icon only to name the product it stands for.

## Sign-in drawings (`src/assets/sign-in`)

Our own drawings for the brand panel of the login, connect, confirm and goodbye pages. They are white and light purple, so they need a purple background. They sit on a glass tile, which is a style and not part of the file.

- The canvas is 96 × 96. Corners and line ends are round, and the tints come from `BRAND_PRIMARY_SHADES`.
- A drawing can move. Put the animation in the file, play it once, and rest on the last picture without `animation`, for reduced motion. `name-tag.svg` is an example.
- A new drawing uses its own prefix for the `id` values, because several drawings can be on one page.

`pnpm run wireframe -- login` shows all of them.

## App logos on the connect page (`src/assets/brands`)

`ConnectAppLogo` shows the logo of the app that asks for access. The webapp picks it by the host of the `client_id`, never by the name that an app gives itself. The artwork is unchanged.

- `cursor.svg`: from LobeHub icons (MIT). Cursor is a trademark of Anysphere, Inc.
- `google-gemini.svg`, `visual-studio-code.svg`, `perplexity.svg` and `mistral.svg`: from dashboardicons.com (homarr-labs/dashboard-icons). Gemini is a trademark of Google LLC, Visual Studio Code of the Microsoft group of companies, Perplexity of Perplexity AI, Inc. and Mistral of Mistral AI.
- `anthropic.svg`, `openai.svg`, `grok.svg` and `hermes.svg` are the marks that Settings also uses.

Bondery is not affiliated with or endorsed by these companies.

## Email icons (`src/assets/email`)

The drawings above the title of our emails, on a 96 px grid. `pnpm run generate:email-images` puts each one on the purple tile and writes a PNG in double size to `apps/webapp/public/images/email`, together with the logo. It draws only new images.

Sent emails link to these files, so never rename or delete one. `--replace <name>.png` draws one again and also changes the emails that people already have. `pnpm run check:email-images` compares the files with `email-images.json`. The rules are in the `bondery-emails` skill, in `references/templates-and-branding.md`.

## Store badges (`src/assets/store-badges`)

The "Get it on" badges link to an app's page in a store. `pnpm run generate:store-badges` embeds each source SVG, unchanged, in `storeBadges.generated.ts`. The script refuses a file with a script, an event handler, an embedded raster image or an external reference. English badges only.

- `google-play.svg`: "Get it on Google Play" badge, from Wikimedia Commons (`Google_Play_Store_badge_EN.svg`, public domain as a text logo). Google Play and the Google Play logo are trademarks of Google LLC. Bondery is not affiliated with or endorsed by Google. Follow the Google Play badge guidelines: do not change the artwork, leave clear space around it, and link it to the app's Play Store page.
- `f-droid.svg`: "Get it on F-Droid" badge, from Wikimedia Commons (`Get it on F-Droid (material design).svg`) by relan, licensed CC BY-SA 3.0. The file is unchanged. F-Droid is a trademark of F-Droid Limited. Bondery is not affiliated with or endorsed by F-Droid.

Use a badge only to link to the app it names, in the app's own store.

## README images (`.github/assets`)

The buttons, the laptop with the phone, and the hub diagram in the root `README.md`. To change one, edit `scripts/generate-readme-assets.ts` and run `pnpm run generate:readme-assets`. Run it too after the website hero screenshot changes, because the laptop shows that image. The phone shows `scripts/readme/person-phone.png`; `pnpm --filter webapp run hero-shot -g person-phone` captures it again. Do not edit the files by hand. The text is outlines, because an SVG image on GitHub cannot load a font.

# Open Graph images

The Open Graph (OG) image is the preview card that a shared link shows. This file gives the steps. The reasons are in `docs/adr/0040-og-images.mdx`. Package facts are in `packages/branding/README.md` and `packages/branding/src/assets/fonts/README.md`.

## Rules

- Takumi draws every image. Do not import `next/og`.
- Call `createOgImageResponse(element)` from `@bondery/branding/og`. Do not make a second helper.
- Every image is WebP, 1200 by 630. The format is set in `createOgImageResponse` and `OG_IMAGE_CONTENT_TYPE` only.
- Use `OgMarketing` for a home page (logotype and a tagline). Use `OgTitled` for every other page (label, title, logotype).
- Fonts come from files in `packages/branding/src/assets/fonts`. A render must not use the network.
- A page `openGraph` object replaces the layout `openGraph` object. Put the image file in the same folder as the `page.tsx` that sets `openGraph`.

## Add an image for a new page

1. Create `opengraph-image.tsx` next to the `page.tsx`.
2. Export `alt` (optional), `size = OG_SIZE` and `contentType = OG_IMAGE_CONTENT_TYPE`. Put every non-export declaration (types, helpers) above the exports. Biome rule `useExportsLast` enforces this.
3. Export a default function that returns `createOgImageResponse(<OgTitled ... />)`. A dynamic segment gives the function `params` as a promise, and the file needs its own `generateStaticParams` unless a parent layout supplies the values (the `[lng]` layout does).
4. Set `twitter: { card: "summary_large_image", ... }` in the page metadata. Without `card`, the page gets the small `summary` card.
5. Do not add an `images` entry to the page metadata. The file supplies the tags.
6. Run `pnpm run smoke:website -- --base http://localhost:26630 --limit 30` against the dev server. It fails when a page has no `og:image` or a wrong one.

Titles longer than 72 characters are cut with an ellipsis (`OG_TITLE_MAX_LENGTH`).

Exception: Next.js rejects an `opengraph-image` file below an optional catch-all segment. The docs (`docs/[[...slug]]`) use the route handler `src/app/og/docs/[...slug]/route.tsx` and `getDocsOgImageUrl`. Do not add another route handler for a page that a file can serve.

## Subtype labels

The label above a title ("Blog", "Docs") comes from `OG_SUBTYPES` in `apps/website/src/lib/og/subtypes.ts`. It reads English-only website catalogs. Add a label there. Do not write the word in an image file.

## Add a page under `[lng]` (a localized page)

- The image gets the locale from `params.lng`. Read the title with `getServerNamespaceTranslations(namespace, locale, prefix)`. Do not read request headers: they are not available when `next build` collects the route.
- Next.js writes the image URL as `/<locale>/<internal path>/opengraph-image-<hash>`. The proxy passes this URL through (`isLocaleMetadataImagePath`). Do not add the image to `routing.pathnames`.

## Add a locale or a script

1. Run `pnpm --filter website run test:og-fonts`. It lists each character that no bundled font has.
2. A Latin or Cyrillic or Greek locale needs no new font if the test passes.
3. For a new script, get an SIL OFL variable font. Subset it with `fonttools` (commands in the fonts README) to WOFF2. Put the file and its licence text in `packages/branding/src/assets/fonts`.
4. Add the file to `OG_FONT_FILES` in `packages/branding/src/og/fonts.ts` and its family to `OG_FONT_FAMILIES` in `constants.ts`. The order is the fallback order.
5. Run `pnpm --filter @bondery/branding run build`, then the test again.

## Checks and what they mean

| Failure                                                       | Meaning                                                                                     | Fix                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `smoke:website`: `expected exactly one og:image, found 0`     | The page set its own `openGraph` and has no image file in its folder.                       | Add `opengraph-image.tsx` next to the page.                              |
| `smoke:website`: `twitter:card is "summary"`                  | The page `twitter` object has no `card`.                                                    | Add `card: "summary_large_image"`.                                       |
| `smoke:website`: `HTTP 307` or `404` on an image              | The proxy redirects the image URL, or the route is missing.                                 | Check `isLocaleMetadataImagePath` and the file location.                 |
| `smoke:website`: `image is AxB`, `Content-Type`, `not a WebP` | The image has the wrong size, type or encoding.                                             | Use `createOgImageResponse` and `OG_SIZE`.                               |
| `test:og-fonts`: `no bundled font`                            | A string has a character that no font file has. The image would show an empty box.          | Add a font (see above) or change the string.                             |
| `test:localized-paths`                                        | A route under `[lng]` is not in `routing.pathnames`, or a route outside it looks localized. | Read the message. Image files under `[lng]` are not routes of their own. |
| `check:package-exports`                                       | A new module in `packages/branding/src` has no export entry.                                | Run `pnpm run sync-exports`, then rebuild the package.                   |

## Commands

```sh
pnpm --filter website run test:og-fonts
pnpm --filter website run test:proxy
pnpm --filter website run test:localized-paths
node --test scripts/check/smoke-website.test.mjs scripts/check/webp-size.test.mjs
pnpm run smoke:website -- --base http://localhost:26630 --limit 30
pnpm run check:changed
```

A change in `packages/branding` needs `pnpm run build:packages` before a manual type check or test.

## Checklist

- [ ] The image file is in the folder of the page that sets `openGraph`.
- [ ] The card is `OgMarketing` for a home page and `OgTitled` for other pages.
- [ ] The label comes from `OG_SUBTYPES`.
- [ ] The page sets `twitter.card` to `summary_large_image` and has no `images` entry.
- [ ] `test:og-fonts` passes for every string the image prints.
- [ ] `smoke:website` passes against the dev server.

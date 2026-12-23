# Links that open in a new tab

Use a link component from `@bondery/mantine-next`. Do not write `target="_blank"` on `Anchor`, `Button`, `UnstyledButton`, or `<a>`.

| Link                            | Component                                               |
| ------------------------------- | ------------------------------------------------------- |
| A page on another site          | `ExternalLink`                                          |
| A Bondery page (docs, website)  | `AnchorLink` with `target="_blank"`                     |
| A link that looks like a button | `ButtonLink` with `target="_blank"`                     |
| An icon-only link               | `ActionIconLink` with `target="_blank"` and `ariaLabel` |

`BrandTileLink` also passes the rule. It is for a brand tile.

## Rules

- `ExternalLink` needs `newTabLabel`. It is the text a screen reader reads after the link. Pass `common` key `a11y.opensInNewTab` from the translator the app already uses. The component has no default, so the build fails without it.
- In a dialog or a dense list, pass `showFavicon={false}`. The favicon is a request to a third-party service.
- An inline link inside translated text uses `TypedTrans` with a named tag, for example `<exportLink>…</exportLink>`. Do not name the tag `link`. `link` is an HTML void element, and the i18n parser drops the text inside it. Split a sentence into two keys only when the locale cannot wrap the words.
- `ExternalLink` renders a plain anchor for an href that is not `http(s)`.
- A link that fits none of these components is a gap in `@bondery/mantine-next`. Add the component. Do not suppress the rule.

## Enforcement

`biome/plugins/use-external-link.grit` fails any JSX element with `target="_blank"` or `target={"_blank"}` unless it is one of the five components above. Three mantine-next files that build a link from a raw anchor are excluded by path: `ExternalLink.tsx`, `PressableCard.tsx`, and `StoreBadgeLink.tsx`. The test is `scripts/check/use-external-link.test.mjs`.

## Checklist

- [ ] No `target="_blank"` on a hand-written anchor or button
- [ ] `ExternalLink` has `newTabLabel` from `common` `a11y.opensInNewTab`
- [ ] A link in a dialog or dense list has `showFavicon={false}`
- [ ] An inline link in translated text uses a named `TypedTrans` tag, not `link`

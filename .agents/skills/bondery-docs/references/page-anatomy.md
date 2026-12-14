# Page anatomy

A docs page is an MDX file with frontmatter. The docs site reads both. Keep the frontmatter
minimal. Add a key only when the page needs it.

## Frontmatter keys

The schema lives in `apps/website/src/lib/collections.ts`. It extends the fumadocs `pageSchema`.

| Key           | Required                                    | Purpose                                                                                  |
| ------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `title`       | Yes                                         | Sidebar label and the H1 on the page                                                     |
| `description` | Yes for every in-scope page                 | Lead paragraph, tile text, meta description, `llms.txt` line. 140-160 characters         |
| `icon`        | Per the authoring guide                     | Tabler name or `si:<Name>` brand logo, shown in the sidebar and folder tiles             |
| `docId`       | Only for app-linked pages                   | Permanent identifier the app uses through `DOC_LINKS`. Never the file path               |
| `docPath`     | Rarely                                      | Overrides the path derived from the file location. Use only when the public slug differs |
| `docSections` | With `docId` when sections must be linkable | Maps a section suffix to an anchor id. Key becomes `<docId>.<key>`                       |
| `hidden`      | Changelog partials and ADRs only            | Hides the page from the sidebar                                                          |
| `full`        | Rarely                                      | Drops the table-of-contents rail when the page is wider than prose                       |

`docId` is created once and kept forever. App code calls `helpDoc="your.docId"` or `doc="your.docId"`.
After a change, run `pnpm run generate:doc-links`.

## `meta.json`

A folder sorts its children with a `meta.json` file. Nothing else sets sidebar order.

| Field         | Type     | Meaning                                                           |
| ------------- | -------- | ----------------------------------------------------------------- |
| `title`       | string   | Folder label in the sidebar                                       |
| `description` | string   | Text of the folder page and its meta description                  |
| `icon`        | string   | Tabler name (`Server`) or `si:<Name>` logo for the folder         |
| `pages`       | string[] | Ordered child slugs. A `"---Label---"` string renders a separator |

Real example, `docs/deploy/meta.json`:

```json
{
  "description": "Run Bondery on your own server. Size the machine, install the Docker Compose stack, set the environment variables and secrets, then update it.",
  "icon": "Server",
  "pages": [
    "---Prerequisites---",
    "requirements",
    "---Getting started---",
    "installation",
    "configuration",
    "---Advanced guides---",
    "features",
    "reverse-proxy",
    "secrets",
    "update",
    "backups"
  ],
  "title": "Self-hosting"
}
```

The root `docs/meta.json` mixes sections with separators:

```json
{
  "pages": [
    "index",
    "---Getting started---",
    "getting-started",
    "apps",
    "bondery",
    "concepts",
    "---Help---",
    "getting-help-and-troubleshooting",
    "---Changelog---",
    "roadmap",
    "changelog",
    "deploy"
  ],
  "title": "Bondery"
}
```

## Icons

Pick an icon in this order:

1. **Tabler first.** Use a [Tabler](https://tabler.io/icons) name without the `Icon` prefix, for example `User` and `Bell`. When Tabler has the exact brand, use it (`BrandApple`, `BrandChrome`, `BrandNextcloud`).
2. **Simple Icons for a brand logo Tabler lacks.** Write `si:<Name>`, where `<Name>` is the [Simple Icons](https://simpleicons.org) package export without the leading `si`. The export `siProtonmail` becomes `icon: si:Protonmail`. Check the logo exists in the installed `simple-icons` package. Some brands are missing or were removed.
3. **Otherwise a generic Tabler icon** that matches the reader's mental model.

Use a brand logo only on a page about that one product. A page that covers several products, or a concept, keeps a generic icon. A logo names the product. It is not an endorsement, and each one belongs to its owner.

Top-level folders need a folder `icon`. Self-host, concepts, and apps pages need a page `icon`. The
authoring guide page does not. Never put an emoji in `meta.json`.

Every name must exist in `apps/website/src/lib/docs-icons.ts`. A Tabler icon goes in the `DOCS_ICONS` map. A
Simple Icons logo is a named import from `simple-icons` plus an entry in `SIMPLE_ICONS`, with a
trademark line in the comment above it. An unknown name throws when the page tree is built, and
`pnpm --filter website run test:docs-icons` fails on it. A bare Simple Icons name (`Protonmail`) is not valid.

Use a roughly square mark. A wide wordmark (Samsung) is unreadable at sidebar size, so that page keeps a generic icon. A Simple Icons logo is one filled shape, not an outline. It takes the sidebar text colour, in both light
and dark, and it has the same size as a Tabler icon. The full per-folder icon table lives
in [docs/contributing/how-to-write-docs.mdx](../../../../docs/contributing/how-to-write-docs.mdx).

## MDX components

Every component below is registered in `apps/website/src/components/mdx.tsx`.

| Component                                | Use when                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| `<Callout type="info \| warn \| error">` | A caveat, a warning, or a non-obvious constraint                                 |
| `<Cards>` / `<Card>`                     | A navigation hub with a small fixed set of destinations                          |
| `<Steps>` / `<Step>`                     | An ordered setup flow, instead of manual `## 1.` headings                        |
| `<Files>` / `<Folder>` / `<File>`        | A repository or directory tree, instead of ASCII art                             |
| `<Accordions>` / `<Accordion>`           | FAQ-style question and answer blocks                                             |
| `<BonderyRepo />`                        | The GitHub repository tile, used on the contributing index                       |
| `<RepoStructureFiles />`                 | The monorepo tree on `contributing/architecture.mdx`. Do not hand-write the tree |
| `<ApiErrorsIndex />`                     | The grouped error-code list on `api/errors/index.mdx`. It reads the error pages  |
| `<ChangelogIndex />`                     | The version list on `changelog/index.mdx`. It reads `docs/changelog/meta.json`   |
| `<OpenAPIPage />`                        | An OpenAPI operation page. Generated content only                                |

## Example: app-linked concept page

This is the frontmatter shape of `docs/concepts/people.mdx`. The app links to this page, so it
carries a `docId`. A section that the app links to deep carries a `docSections` entry.

```yaml
---
title: "People"
icon: User
docId: concepts.people
docSections:
  adding-people: adding-people
description: People are the records at the center of Bondery. Learn which fields a person holds, how photos and social links work, and how to find them again.
---
```

The anchor for the section lives in the body, under the heading:

```mdx
## Adding people

<a id="adding-people" />
```

MDX does not support the `{#anchor}` shorthand. `check:docs:links` looks for the `id="..."` form.

## Reference checklist

- [ ] `title` set, and it matches the sidebar entry
- [ ] `description` is one line of 140-160 characters
- [ ] `icon` set where the authoring guide requires one
- [ ] `docId` added only when the app links to the page, then `pnpm run generate:doc-links`
- [ ] `docSections` anchors exist in the body as `<a id="..." />`
- [ ] The nearest `meta.json` lists the page

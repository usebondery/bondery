# Docs map

Every page in `docs/` belongs to one audience, one register, and one owner skill. Pick the folder
first. The folder decides the reader, the writing register, and the docs tab on the website.

| Folder                                    | Audience                      | Register         | Owner skill                                                            | Example page                                                                                       |
| ----------------------------------------- | ----------------------------- | ---------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `index.mdx`                               | Everyone                      | Orwell-Hemingway | `bondery-brand`, `bondery-ux`                                          | [docs/index.mdx](../../../../docs/index.mdx)                                                       |
| `getting-started.mdx`                     | New users                     | Orwell-Hemingway | `bondery-ux`                                                           | [docs/getting-started.mdx](../../../../docs/getting-started.mdx)                                   |
| `getting-help-and-troubleshooting.mdx`    | Users who are stuck           | Orwell-Hemingway | `bondery-support-replies`                                              | [docs/getting-help-and-troubleshooting.mdx](../../../../docs/getting-help-and-troubleshooting.mdx) |
| `roadmap.mdx`                             | Users and prospects           | Orwell-Hemingway | `bondery-roadmap`                                                      | [docs/roadmap.mdx](../../../../docs/roadmap.mdx)                                                   |
| `concepts/`                               | Users learning the data model | Orwell-Hemingway | `bondery-ux`, `bondery-core`                                           | [docs/concepts/people.mdx](../../../../docs/concepts/people.mdx)                                   |
| `apps/`                                   | Users choosing a client       | Orwell-Hemingway | `bondery-ux`, `bondery-chrome-extension`                               | [docs/apps/webapp.mdx](../../../../docs/apps/webapp.mdx)                                           |
| `bondery/`                                | Users performing a task       | Orwell-Hemingway | `bondery-ux`, `bondery-api`                                            | [docs/bondery/import.mdx](../../../../docs/bondery/import.mdx)                                     |
| `api/index.mdx`, `api/authentication.mdx` | Integrators                   | ASD-100          | `bondery-api`, `bondery-security`                                      | [docs/api/authentication.mdx](../../../../docs/api/authentication.mdx)                             |
| `api/guides/`                             | Integrators                   | ASD-100          | `bondery-api`                                                          | [docs/api/guides/bulk-import-contacts.mdx](../../../../docs/api/guides/bulk-import-contacts.mdx)   |
| `api/api-reference/`                      | Integrators                   | ASD-100          | `bondery-api` (generated)                                              | [docs/api/api-reference/index.mdx](../../../../docs/api/api-reference/index.mdx)                   |
| `api/errors/`                             | Integrators handling failures | ASD-100          | `bondery-api`                                                          | [docs/api/errors/index.mdx](../../../../docs/api/errors/index.mdx)                                 |
| `deploy/`                                 | Self-host operators           | ASD-100          | `bondery-release`, `bondery-core`, `bondery-security`                  | [docs/deploy/installation.mdx](../../../../docs/deploy/installation.mdx)                           |
| `contributing/`                           | Contributors                  | ASD-100          | `bondery-database`, `bondery-core`, `bondery-api`, `bondery-analytics` | [docs/contributing/architecture.mdx](../../../../docs/contributing/architecture.mdx)               |
| `changelog/`                              | Users and operators           | Orwell-Hemingway | `bondery-changelog`                                                    | [docs/changelog/index.mdx](../../../../docs/changelog/index.mdx)                                   |
| `adr/`                                    | Maintainers and agents only   | ASD-100          | `bondery-core`                                                         | [docs/adr/0009-relationship-graph.mdx](../../../../docs/adr/0009-relationship-graph.mdx)           |

Other owner skills that apply by topic: `bondery-writing` for the register, `bondery-skill-authoring`
for skill files, `bondery-docs` for structure.

## Public URLs and docs tabs

The page path under `docs/` becomes the public URL. A folder `index.mdx` maps to the folder URL.
For example `docs/deploy/installation.mdx` is `/docs/deploy/installation`, and
`docs/contributing/index.mdx` is `/docs/contributing`.

A folder with no `index.mdx` renders a folder index page. Each child becomes a tile with its
`description`. `deploy/`, `apps/`, `concepts/`, `bondery/`, `api/guides/`, and `contributing/guides/`
behave this way.

Docs tabs come from the URL prefix. See `apps/website/src/lib/docs-tabs.ts` and `tabForDocsUrl`
in `apps/website/src/lib/docs-search.ts`.

| Tab                | URL prefix                   | Content                                               |
| ------------------ | ---------------------------- | ----------------------------------------------------- |
| How to use Bondery | `/docs` and every other path | Welcome, concepts, apps, how-to, changelog            |
| Self-host          | `/docs/deploy`               | Requirements, installation, configuration, operations |
| Integrate          | `/docs/api`                  | API introduction, guides, reference, error codes      |
| Develop            | `/docs/contributing`         | Architecture, setup, conventions                      |

A misplaced page lands in the wrong tab. `/docs/concepts/people` shows under How to use Bondery.
The same page under `/docs/api/concepts/people` would show under Integrate and mislead integrators.
Treat a wrong tab as a user-visible bug.

## Agent surfaces

The docs site publishes extra views for agents. Do not maintain them by hand.

| Surface            | URL                        | Source                                                           |
| ------------------ | -------------------------- | ---------------------------------------------------------------- |
| `llms.txt` index   | `/llms.txt`                | Generated from the page tree, plus OpenAPI and API catalog links |
| Full text          | `/llms-full.txt`           | Generated by fumadocs from every page body                       |
| Markdown page view | `/docs/<slug>.md`          | Rendered from `get-llm-text.ts`                                  |
| API catalog        | `/.well-known/api-catalog` | RFC 9727 Linkset that points at `/openapi.yaml`                  |

Each markdown view opens with the title, the public URL, the GitHub source URL, and the
`description`. A missing `description` leaves a gap at the top of that view.

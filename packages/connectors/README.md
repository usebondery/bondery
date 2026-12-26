# @bondery/connectors

Internal connectors that read data from third-party sites. One implementation serves every host that can run inside the site's own document: the Bondery Chrome extension today, and Bondery Bridge later.

## Scope

- `@bondery/connectors/linkedin` reads a LinkedIn profile (identity, bio, location, work history, education) from the page DOM and the Voyager API.
- `@bondery/connectors/instagram` reads an Instagram profile from the page DOM and from the profile query response that its network interceptor catches. The interceptor takes a callback, so the host chooses how the meta travels.
- Code that serves every network sits in `src/shared`.
- The package has no extension APIs and keeps no state between calls. Hosts pass in logging, debug flags, and any caching policy.
- Internal modules are not exported. Import only from a network barrel (`linkedin`, `instagram`).

## LinkedIn sections

`scrapeSections(ctx)` scrapes five sections (identity, location, bio, work history, education) and returns a `ScrapeReport`. Each section reports `ok`, `empty`, `blocked`, `layout-drift` or `failed`, with the selector ids that matched. A second signal, `presence()`, tells "the profile has no such data" from "LinkedIn changed its markup". Sections run two at a time. A 429, 999 or login-wall redirect stops the scrape and keeps the finished sections. `scrapeLinkedInProfile(host, handle)` runs the same sections and returns only the merged wire profile.

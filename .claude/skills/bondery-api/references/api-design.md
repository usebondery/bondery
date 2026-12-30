# API design — URLs, response shapes, lists, and pagination

Bondery list APIs use three response tiers. Choose the tier that matches dataset size and client needs.

## Resource and URL naming

Canonical path constants: `API_ROUTES` in `packages/helpers/src/globals/paths.ts`. Mount order: `apps/api/src/routes/register-all.ts`.

### Rules

| Pattern               | Convention                                        | Examples                                                         |
| --------------------- | ------------------------------------------------- | ---------------------------------------------------------------- |
| Resource roots        | Plural nouns                                      | `/contacts`, `/groups`, `/tags`, `/interactions`                 |
| Current user          | Singular `/me`                                    | `/me/settings`, `/me/api-keys`                                   |
| Multi-word segments   | kebab-case                                        | `/map-pins`, `/merge-recommendations`, `/important-dates`        |
| Path params           | `:id` (UUID)                                      | `/contacts/:id`, `/groups/:id/contacts`                          |
| Static before dynamic | Static siblings before `/:id`                     | `/contacts/select`, `/contacts/by-social` before `/contacts/:id` |
| Nested sub-resources  | `/{resource}/{id}/{sub}`                          | `/contacts/:id/relationships`, `/tags/:id/contacts`              |
| Actions               | Verb-like static segments where CRUD does not fit | `/contacts/merge`, `/subscriptions/checkout`                     |

### Fastify vs BFF paths

- **Fastify** mounts routes **without** `/api` prefix (`/contacts`, not `/api/contacts`)
- **Webapp BFF** prepends `/api` via `toBffApiPath()` on the webapp origin
- Route file comments may say `/api/contacts` — that reflects the BFF path, not the Fastify mount

### Registration order

Path tiers and HTTP method order affect published GitBook docs. See [api-route-ordering.md](./api-route-ordering.md).

### Naming anti-patterns

```text
# GOOD
/contacts                    # plural resource
/contacts/map-pins           # kebab-case
/contacts/:id/groups         # nested ownership

# BAD
/getContacts                 # verb in URL
/contact                     # singular collection
/team_members                # snake_case in URLs
/contacts/:id/getOrders      # verb in nested resource
```

## Response shapes (resource-keyed)

Bondery success responses use **resource-keyed** top-level keys — not a generic `{ data }` envelope. Only errors use a wrapper.

| Pattern               | Shape                                              | When                                  |
| --------------------- | -------------------------------------------------- | ------------------------------------- |
| Single resource       | `{ contact: {...} }`                               | GET/PATCH single resource, 201 create |
| Paginated list        | `{ contacts: [...], pagination: {...} }`           | People-style lists                    |
| Collection            | `{ groups: [...], totalCount: N }`                 | Small bounded catalogs                |
| Collection (no count) | `{ relationships: [...] }`                         | Unbounded sub-resource lists          |
| Message               | `{ message: "..." }`                               | Bulk deletes, confirmations           |
| Action result         | `{ addedCount: N }`                                | Membership adds                       |
| Error                 | `{ error: { code, type, message, doc_url, ... } }` | All 4xx/5xx                           |

### Why not `{ data }`?

- Clients deserialize by resource key (`contact`, `contacts`, `group`)
- OpenAPI schemas use `makePaginatedListResponseSchema("contacts", itemSchema)` and `makeListResponseSchema("groups", itemSchema)` in `packages/schemas/src/entities/_shared/schema.ts`
- TypeScript types map directly to response keys — no extra unwrap layer
- Industry `{ data }` envelopes are common for public APIs; Bondery is a owned monorepo where explicit keys improve client ergonomics

### Examples

**Single contact:**

```json
{ "contact": { "id": "...", "firstName": "...", "avatar": null } }
```

**Paginated contacts:**

```json
{
  "contacts": [],
  "pagination": {
    "limit": 50,
    "offset": 0,
    "totalCount": 142,
    "hasMore": true,
    "sort": "nameAsc",
    "search": null
  }
}
```

**Groups list (collection tier):**

```json
{ "groups": [], "totalCount": 3 }
```

## Response tiers

### Paginated (large datasets)

Use for contacts, group members, interactions, tag members, chat sessions/messages, merge recommendations, and any list that can grow without bound.

**Query parameters** (full words — no abbreviations):

| Param    | Type    | Default       | Notes                                                       |
| -------- | ------- | ------------- | ----------------------------------------------------------- |
| `limit`  | integer | `50`          | Clamped to `1`–`200`; echoed in `pagination.limit`          |
| `offset` | integer | `0`           | Non-negative; echoed in `pagination.offset`                 |
| `search` | string  | —             | Trimmed; whitespace-only treated as absent (`null` in meta) |
| `sort`   | string  | route default | Effective sort echoed in `pagination.sort`                  |

**No cursor pagination.** Bondery does not use `cursor`, `page_token`, `after_id`, or keyset pagination. Use offset only.

**Response shape:**

```json
{
  "contacts": [],
  "pagination": {
    "limit": 50,
    "offset": 0,
    "totalCount": 0,
    "hasMore": false,
    "sort": "nameAsc",
    "search": null
  }
}
```

The collection key varies (`contacts`, `interactions`, `sessions`, `messages`, `recommendations`, etc.). `pagination` is always present, including empty results.

**Rules:**

- `totalCount` = full match count across all pages (not current page length).
- `hasMore` = server-computed: `offset + items.length < totalCount`.
- Clients must use `pagination.hasMore` for “load more” UI — do not re-derive from `items.length` vs `totalCount` (breaks during search).
- Use `buildPaginatedResponse` / `buildPaginationMeta` in `apps/api/src/lib/data/pagination.ts`.
- Filter bodies use `search`, not `q` (`contactsFilter.search`, `memberFilter.search`, `contactFilter.search`).
- Every `ORDER BY` ends with a unique column, usually `id`. See [Stable page order](#stable-page-order).

### Stable page order

Offset pagination runs one query for each page. Each query sorts the full match set again. When two rows share the sort value, PostgreSQL can return them in a different order for the next query. One row then crosses the page boundary. It appears on two pages, and another row disappears from the result.

End the `ORDER BY` with a unique column, usually `id`. The sort then has no ties, and `offset` pages cannot overlap.

```ts
// GOOD — total order, stable across page requests
orderBy: [{ firstName: "asc" }, { id: "asc" }];

// BAD — ties have no defined order
orderBy: {
  firstName: "asc";
}
```

The rule covers every paginated query, including Prisma `skip`/`take` and raw SQL `limit`/`offset`:

| Query                                                        | Tiebreaker                                          |
| ------------------------------------------------------------ | --------------------------------------------------- |
| `services/contacts/query-people-page.ts`                     | `{ id: "asc" }` on every sort                       |
| `services/groups/queries.ts`, `services/tags/queries.ts`     | `{ id: "asc" }` on every sort                       |
| `services/interactions/queries.ts`                           | `{ id: "desc" }` after `date desc`                  |
| `routes/chat/sessions.ts`                                    | `{ id }` after `updatedAt desc` and `createdAt asc` |
| `routes/contacts/merge/recommendations.ts`                   | `{ id: "desc" }` after `score`, `createdAt`         |
| `packages/db/prisma/sql/functions.sql` → `search_people_ids` | `p.id asc` after `rank desc, first_name asc`        |

Cursor pagination has the same need. `fetchSyncChangeLogRows` orders by `server_sequence, change_index`, and a unique index covers that pair, so it is already safe.

A repeated row reaches the client as two rows with one `id`. React then logs `Encountered two children with the same key`, because the table uses the contact id as the row key.

Measured on a 1361-contact account with 50-row pages: `nameAsc` repeated 12 rows across adjacent pages, `surnameAsc` repeated 43, and `interactionAsc` repeated 92. The `id` key removed every repeat. `EXPLAIN` showed the same plan and sort memory, so the key costs nothing.

To check a new list, fetch two adjacent pages and compare ids:

```sql
-- Any duplicate row means the ORDER BY is incomplete.
select count(*) from page_a join page_b using (id);
```

### Search

- Query param: **`search`** (not `q`)
- Webapp product URLs use **`next_action`** for pending UI actions — see [url-query-params.md](./url-query-params.md)
- Trimmed on input; whitespace-only → no filter, `pagination.search: null`
- People lists use fuzzy `search_people_ids` RPC via `countSearchPeopleIds()` in `apps/api/src/lib/data/search.ts`
- Geocode suggest uses `search` (required, min 3 chars) — separate from people list search

**Endpoints with `search`:** `GET /contacts`, `GET /contacts/select`, `GET /groups/:id/contacts`, `GET /tags/:id/contacts` (via `peopleListQuerySchema`). `GET /interactions` uses `interactionsListQuerySchema`: optional `search`, plus inclusive `start_date` and `end_date` (ISO datetime). Sort stays `dateDesc`. There is no `sort` param.

### Date bounds

List date filters use `start_date` and `end_date`. Do not use `start`, `end`, `from`, or `to`. Do not add an alias.

`GET /interactions` treats both bounds as inclusive on `interaction.date`. `start_date` after `end_date` is the existing Zod 400. The message is `start_date must not be after end_date`. There is no new error code.

The interactions page URL uses the same names. The values are `YYYY-MM-DD`. The client converts `start_date` to local midnight and `end_date` to local `23:59:59.999` before the request.

### Sort

Sort values from `contactSortOrderSchema` in `packages/schemas/src/entities/contact/list-schema.ts`:

```text
nameAsc | nameDesc | surnameAsc | surnameDesc
interactionAsc | interactionDesc | createdAtAsc | createdAtDesc
```

- Default when omitted: `nameAsc` (via `resolveSort()`)
- Effective sort echoed in `pagination.sort`
- Chat messages: optional `sort: "createdAtAsc"` only
- Merge recommendations: fixed `sort: "scoreDesc"` server-side

**Endpoints with `sort`:** same people-list routes as `search`.

### Endpoints without search/sort

| Endpoint             | Query schema             | Notes                         |
| -------------------- | ------------------------ | ----------------------------- |
| `GET /groups`        | `previewListQuerySchema` | `previewLimit` only           |
| `GET /tags`          | `previewListQuerySchema` | `previewLimit` only           |
| `GET /chat/sessions` | `paginationQuerySchema`  | Server sorts `updatedAt desc` |
| `GET /sync/pull`     | `syncPullQuerySchema`    | `since`, `limit`, `waitMs`    |

### Collection (small per-user catalogs)

Use for `GET /api/groups`, `GET /api/tags` — bounded per-user lists.

```json
{
  "groups": [],
  "totalCount": 3
}
```

No `pagination` block. No `limit`/`offset` query params. Both routes accept optional `previewLimit` and avatar transform params via `previewListQuerySchema` (`previewLimit`, `avatarSize`, `avatarQuality`).

### Capped (map pins, suggest)

Use when returning a bounded slice with optional truncation flag (e.g. map pins). `limit` only; no offset pagination envelope unless the route is promoted to Paginated tier.

## Writes are atomic (ACID)

A mutation succeeds as a whole or changes nothing. A client that gets an error can send the same request again.

| Property    | Rule for an API command                                                          |
| ----------- | -------------------------------------------------------------------------------- |
| Atomicity   | All writes of one command commit in one transaction, with their sync log rows    |
| Consistency | A rule that must always hold is a database constraint. A duplicate answers `409` |
| Isolation   | A command that reads a value to decide a write locks the row first               |
| Durability  | The API answers, wakes phones and starts side effects only after the commit      |

- A `4xx` or `5xx` answer means that nothing was saved. Do not answer an error after a partial write.
- A bulk endpoint is one command. It saves all items or none, unless its response reports each item, as `POST /sync/push` does.
- The domain function owns the transaction, not the route. REST, MCP, chat and sync push share it.

Read [atomic-writes.md](./atomic-writes.md) before you write a command: which helper to use, the code pattern, locks, side effects and the rollback test.

## Breaking changes

Bondery owns API + webapp + mobile. Ship contract changes in one coordinated deploy:

- No silent aliases (`q` → use `search` only).
- No top-level `totalCount`/`limit`/`offset` on paginated responses — nest under `pagination`.
- Update all clients and OpenAPI path docs together.

See [versioning.md](./versioning.md) for non-breaking vs breaking classification.

## Edge cases

| Case                         | Expected                                                  |
| ---------------------------- | --------------------------------------------------------- |
| `search` whitespace only     | No search filter; `pagination.search: null`               |
| `offset` beyond `totalCount` | `items: []`, `hasMore: false`, `totalCount` unchanged     |
| `limit` > 200 or < 1         | Clamped; echoed in `pagination.limit`                     |
| Last partial page            | `hasMore: false` even if `items.length < limit`           |
| Sort omitted                 | Server default applied; echoed in `pagination.sort`       |
| Search + scoped filter       | Count RPC respects same scope (group, tag, keep-in-touch) |

## Implementation references

- Shared Zod: `paginationMetaSchema`, `makePaginatedListResponseSchema` in `packages/schemas`
- API helpers: `apps/api/src/lib/data/pagination.ts`
- Search count: `count_search_people_ids` RPC via `countSearchPeopleIds()` in `apps/api/src/lib/data/search.ts`
- Client normalizer: `normalizePaginatedList` in webapp/mobile fetchers

## Documentation order

GitBook API reference order follows Fastify route registration order. Path tiers, HTTP method order, sidebar tag order, and CI checks are documented in [api-route-ordering.md](./api-route-ordering.md).

## Checklist

- [ ] Correct response tier chosen (Paginated / Collection / Capped)
- [ ] Resource URL follows naming conventions (plural, kebab-case, static-before-dynamic)
- [ ] Paginated responses use nested `pagination` with server `hasMore`
- [ ] Offset pagination only — no cursor params
- [ ] Every paginated `ORDER BY` ends with a unique column (`id`) — no tied rows across pages
- [ ] `search` param (not `q`); sort enum from `contactSortOrderSchema` where applicable
- [ ] Product deep-link actions use `next_action` from `NEXT_ACTIONS` — see [url-query-params.md](./url-query-params.md)
- [ ] An error answer means that nothing was saved, see [atomic-writes.md](./atomic-writes.md)
- [ ] Zod response schema uses resource-keyed factory (`makePaginatedListResponseSchema`, etc.)
- [ ] Breaking changes coordinated across API + all clients + OpenAPI

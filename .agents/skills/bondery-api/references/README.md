# API references

Bondery API contracts, transport, and mobile sync.

| File                                             | Topic                                                                            |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| [api-design.md](./api-design.md)                 | Response tiers, URLs, offset pagination, stable page order                       |
| [health-probes.md](./health-probes.md)           | Liveness, readiness, BFF health proxy, extension manifest                        |
| [status-codes.md](./status-codes.md)             | HTTP status code reference                                                       |
| [api-usage.md](./api-usage.md)                   | Transport wrappers, 401/outage, webapp domains                                   |
| [api-mutations.md](./api-mutations.md)           | Create/update return full objects                                                |
| [atomic-writes.md](./atomic-writes.md)           | ACID: one command is one transaction, locks, side effects, retries               |
| [idempotency-keys.md](./idempotency-keys.md)     | `Idempotency-Key` on authenticated `POST` and `PATCH`                            |
| [api-errors.md](./api-errors.md)                 | Stripe-style error catalog and server throw patterns                             |
| [fastify-routes.md](./fastify-routes.md)         | Zod schemas, OpenAPI, logging                                                    |
| [api-route-ordering.md](./api-route-ordering.md) | Published doc order, path tiers                                                  |
| [rate-limits.md](./rate-limits.md)               | Per-route and global rate limits                                                 |
| [versioning.md](./versioning.md)                 | No URL versioning, coordinated deploy, protocol headers                          |
| [sync-architecture.md](./sync-architecture.md)   | Mobile offline sync (pull, outbox, wake)                                         |
| [mcp-tools.md](./mcp-tools.md)                   | MCP tool verbs (`create`/`get`/`update`/`delete`/`search`), prompts, REST vs MCP |
| [url-query-params.md](./url-query-params.md)     | Query names: API `search`, webapp `next_action` / `redirect`                     |

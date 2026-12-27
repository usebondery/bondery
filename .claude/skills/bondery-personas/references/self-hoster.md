# Self-hoster

> "I want it running on my own server tonight, and I do not want an update to break it."

|                 |                                                                                      |
| --------------- | ------------------------------------------------------------------------------------ |
| **Job**         | Own their contact data on their own VPS, with little maintenance                     |
| **Trigger**     | Decided as a [repo visitor](./repo-visitor.md), or left a hosted tool                |
| **Device**      | A terminal over SSH, with the docs in a browser beside it                            |
| **Time budget** | One evening for the install. Ten minutes for an update                               |
| **Skill**       | Good with Docker Compose, DNS, and a reverse proxy. Does not read TypeScript for fun |

## Sources they open, in order

1. [Requirements](../../../../docs/deploy/requirements.mdx) and [Installation](../../../../docs/deploy/installation.mdx)
2. `deploy/bondery/docker-compose.yml` and its `.env.example`
3. [Configuration](../../../../docs/deploy/configuration.mdx), [Reverse proxy](../../../../docs/deploy/reverse-proxy.mdx), and [Optional features](../../../../docs/deploy/features.mdx)
4. `docker compose logs`, then a search for the exact error text
5. GitHub issues
6. For an update: [Updates](../../../../docs/deploy/update.mdx) and the [changelog](../../../../docs/changelog/)

They do not open `docs/contributing/`. A step that exists only there does not exist for them.

## Cares about, in order

1. **It starts on the first try**, or the error names the variable and the fix
2. **Updates are safe**: they know what changed, what to edit, and how to return to the old version
3. **Nothing outside is mandatory**: no Stripe, Anthropic, Mapy.com, or PostHog account
4. **Their data stays theirs**: no surprise outbound calls, and a backup that restores
5. **It fits their server**: RAM, ports, and the proxy that already runs there

## Does not care about

- Plans, prices, and upgrade prompts. A paid-plan screen on their own server looks like a defect
- Dokploy, unless they use it
- Release candidates. Production versions are the only channel for them

## Knows and does not know

- Knows containers, volumes, logs, and certificates from a public CA.
- Does not know why internal services use private CAs and mutual TLS.
- Does not know which variables have safe defaults.
- Does not know Bondery's internal words: `pre_start`, transports, feature registry.

## Intended path

**Install:** check requirements, copy `.env.example`, fill domains and secrets, connect the proxy, start the stack, check `/health/ready`, then sign in and add a person.

**Update:** read the changelog, take a backup, get the new compose files, run the upgrade, check health, then continue with their day.

## Leaves when

- A required value has no explanation of what it is or how to generate it
- The container stops, and the log does not name the cause
- The docs assume one proxy product, and theirs is missing
- A feature that they did not configure breaks a page that they need
- An update needs a manual step that the changelog does not mention
- They fix the same problem twice after two updates

## Evidence

| Label      | Claim                                                                                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Reported` | With billing off and no Stripe account, Settings sent the user to the sign-in page. The person found the exact cause in the compiled code and wrote a full report ([#182](https://github.com/usebondery/bondery/issues/182)) |
| `Reported` | The website promised self-host docs that did not exist at that time ([#16](https://github.com/usebondery/bondery/issues/16))                                                                                                 |
| `Assumed`  | The time budget, the ranking of cares, and the single-user server                                                                                                                                                            |

Issue #182 shows two things. This persona can debug deeply when they must. They also tried the product with every optional service off, so test that setup first.

## Questions to ask as this persona

- Which of these variables must I set, and which can stay blank?
- What does the product do when this service is not configured?
- What do I edit by hand in this update, and where does it say so?
- How do I return to the version that worked?

# Outbound requests (SSRF)

**Read this when** server code opens a URL, or a field accepts a URL that the server will open: an avatar, a photo, a logo, a webhook, a link preview, a feed.

## The vulnerability pattern

Server-side request forgery (SSRF): a caller supplies a URL, and the server opens it from inside the private network. The caller can then reach what only the server can reach: loopback, Compose services, the Docker host, and the cloud metadata address (`169.254.169.254`).

It looks harmless in review:

```ts
// Vulnerable: the caller chooses the host
if (avatarUri.startsWith("http")) {
  const response = await fetch(avatarUri); // any address, follows redirects, no deadline
  const blob = await response.blob(); // the whole body is in memory before the size check
  validateImageUpload({ size: blob.size, type: blob.type });
}
```

Bondery had this in the vCard import, the LinkedIn and extension import, and the sign-in avatar import (fixed in 1.12.1). Image checks after the download did not help: the request was already sent.

**A URL is untrusted when its host comes from** a request body, an uploaded file, a stored user field, an OAuth profile, or a model. These arguments do not make it trusted:

- "Our parser or our extension produced it." A caller can send the request by hand.
- "The user is signed in." Anyone can sign up. A signed-in user can also import a file that someone else wrote.
- "The schema says it is a data URI." A `describe()` text checks nothing.

## Fixes that do not work

| Attempt                                        | Why it fails                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Check the URL text for `localhost` or `10.`    | `2130706433`, `0x7f.1`, `[::ffff:127.0.0.1]`, or a public name that resolves to a private address |
| Look up the DNS name, check it, then `fetch()` | `fetch()` looks it up again and can get another address (DNS rebinding)                           |
| Check the first URL only                       | A public host redirects to a private one                                                          |
| Pass `blockList` to `https.request()`          | Node ignores it for HTTPS **without an error**. It works for `http` only                          |
| Override `lookup` only                         | Node does not call it when the host is an IP address                                              |
| Block `::/3` in a `net.BlockList`              | It also blocks every IPv4 address, because Node compares IPv4 in its mapped IPv6 form             |
| Trust `Content-Length`                         | A server can leave it out or lie                                                                  |

## What to use

Everything is in `apps/api/src/lib/outbound/`:

- **An image:** `fetchImage(url, { purpose })`. It returns `null` for a refused URL, a failed request, or a body that is not an image.
- **Other content:** `fetchUntrustedUrl(url, { accept, maxBytes })`.
- **Our own stored files:** `getStorage().get()`. Do not fetch them over HTTP.
- **A host fixed in code or operator configuration** (Mapy.com): a direct `fetch()` with a `signal` is fine. Put it in one client file with a default timeout, as `lib/integrations/mapy-client.ts` does, and add that file to the exceptions in the Biome plugin.

The module checks the address on the socket after DNS, checks each redirect (3 at most, never from `https` to `http`), sets one deadline for all hops and the body, and counts bytes while it reads. `biome/plugins/no-direct-outbound-request.grit` rejects a direct request anywhere else in the API. It cannot see a request that a dependency sends, so review each new dependency that accepts a URL.

## Every outbound call has a deadline

This includes a host fixed in code. A trusted host can still hang, and a hung call holds the request, its memory and sometimes a database connection. The platform does not help: Node `fetch()` waits 5 minutes for the headers, Stripe 80 s for each attempt, Nodemailer 10 minutes on a silent socket, and Redis without end.

- Set the default in the shared wrapper or client. A caller that needs longer overrides it there, with a comment that says why.
- A call through a library needs the limit of that library. `fetch()` rules do not see it.
- The deadline covers the body too. A streamed response is the exception: limit the time to the headers, and stop the stream when the client disconnects.
- Treat a timeout as "unknown", not as "no". Do not cache it as a miss.
- Do not make a network call inside a database transaction ([atomic writes](../../bondery-api/references/atomic-writes.md)).

| Call                   | Limit                                  | Where                              |
| ---------------------- | -------------------------------------- | ---------------------------------- |
| Untrusted URL          | 8 s for all hops and the body          | `lib/outbound/outbound-fetch.ts`   |
| Mapy.com               | 5 s                                    | `lib/integrations/mapy-client.ts`  |
| Stripe                 | 15 s for each of 2 attempts            | `services/billing/stripe.ts`       |
| Email                  | 10 s to connect, 60 s of silence       | `lib/notifications/transporter.ts` |
| Redis                  | 0.5 s to connect, 2 s for each command | `lib/data/redis.ts`                |
| Object storage         | 5 s to connect, 30 s of silence        | `lib/storage/s3.ts`                |
| Chat title             | 15 s                                   | `services/chat/title.ts`           |
| Chat answer (streamed) | Stops when the client disconnects      | `services/chat/agent.ts`           |

`biome/plugins/require-fetch-deadline.grit` rejects a `fetch()` without a `signal` in app and package code, with no exempt files. For the clients of our own API, see [API usage](../../bondery-api/references/api-usage.md).

## Rules for callers

- Run downloads in batches (`mapInBatches`, `IMAGE_FETCH_CONCURRENCY`). One request can carry many URLs.
- Do not tell the client why a fetch failed. "Refused", "timeout", and "not an image" together make a port scanner.
- Log the host, never the full URL. A path or query can hold personal data.
- A failed photo must not fail the import. Save the contact without it.
- Add no setting that allows private addresses. It would become a permanent hole.

`EXPECTED_HOSTS` in `fetch-image.ts` only logs a download from a host that is not on the list. Before you make it refuse, read those logs in production: a missing host would drop photos without a visible error.

## Known-safe

- `fetchClientMetadataResource` (`@better-auth/cimd/node`, MCP client discovery) checks and pins the address, and does not follow redirects.
- Embedded vCard photos (`data:` URIs) and uploads never open a URL.

Design record: `docs/adr/0041-outbound-requests.mdx`.

## Outbound checklist

- [ ] Every URL the change opens is classified as fixed-host or untrusted
- [ ] An untrusted URL goes through `lib/outbound/`
- [ ] Every outbound call has a deadline, also to a fixed host and through a library
- [ ] The response does not reveal why a fetch failed
- [ ] A change to the module keeps the real-socket tests for HTTP **and** HTTPS (`outbound-fetch.test.ts`)

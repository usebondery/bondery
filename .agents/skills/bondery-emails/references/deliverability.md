# Deliverability

Bondery-specific sending policy plus pointers to generic best practices.

## Production setup

- **ESP:** Plunk via SMTP (`BONDERY_PRIVATE_EMAIL_*`)
- **From domain:** Use a dedicated subdomain for transactional mail (e.g. `mail.usebondery.com`) when possible — isolates reputation from root domain and future marketing
- **DNS:** SPF, DKIM, and DMARC configured in Plunk dashboard / DNS provider for the sending domain

## Bondery checklist (before new from-domain or ESP change)

- [ ] SPF/DKIM/DMARC records published and verified in Plunk
- [ ] From address domain matches authenticated sending domain
- [ ] Links and images in templates use same domain as From where possible
- [ ] No link or open tracking on transactional emails
- [ ] No `no-reply@` From — use reply-capable addresses
- [ ] Subprocessor registry and Privacy Policy updated ([bondery-legal](../../bondery-legal/references/subprocessor-registry.md))
- [ ] Test with real mailbox — never intentional hard bounces to fake addresses

## BIMI (logo in the inbox)

BIMI shows our logo next to our mail. It needs three parts: DMARC at `p=quarantine` or `p=reject`, a logo file, and a DNS record.

- **Logo:** `https://usebondery.com/bimi.svg`. The website build makes it from `packages/branding/src/assets/icon.svg` with `packages/branding/scripts/bimi-svg.ts`. Do not point the record at `/logo.svg`: it is not SVG Tiny PS and its corners are transparent.
- **DNS record:** TXT at `default._bimi.usebondery.com`, value `v=BIMI1; l=https://usebondery.com/bimi.svg;`. Publish it only after the file is live.
- **DMARC:** never set `p=none`, `sp=none` or a `pct` below 100 on `usebondery.com`. Each one turns BIMI off.
- **Who shows it with no certificate:** Yahoo and AOL, for bulk mail from a sender with enough reputation. Gmail never does. It needs a certificate (VMC or CMC) in the `a=` tag. That work is Plane MAIN-434.
- **With a certificate:** the logo is tied to the certificate, so an icon change then needs a new certificate.

Check the record: `dig TXT default._bimi.usebondery.com +short`.

## Content limits

- Gmail clips HTML over **102KB** — keep templates lean; avoid heavy images
- Prefer HTML-light transactional emails

## Volume and warmup

Mailbox providers distrust sudden volume spikes. New domains or ESP changes need gradual warmup — coordinate with infra before bulk sends.

## Generic best practices

For vendor-neutral deliverability guidance (subdomains, DMARC details, testing):

- [Resend: Top 10 email deliverability tips](https://resend.com/blog/top-10-email-deliverability-tips)
- Upstream `email-best-practices` skill (`.agents/skills/email-best-practices/SKILL.md`)

## Bounces and complaints

Plunk (the ESP) can POST bounce and complaint events. **Bondery does not consume those webhooks** and does not keep a product suppression list. We still send to any address the trigger path asks for.

That is list-hygiene debt: hard bounces and spam complaints should stop future sends immediately, or mailbox providers punish the domain. Provider dashboards may suppress some traffic; the API does not.

Follow-up (not in this package): ingest Plunk bounce/complaint webhooks, store suppressed addresses, and check that list in `sendRenderedEmail` before SMTP.

## TLS

Use correct port/TLS settings for Plunk — see [sending-and-env.md](./sending-and-env.md). Misconfigured TLS can cause intermittent delivery failures.

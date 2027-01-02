# Triggers and idempotency

## Trigger map

| Email           | Trigger                                       | Path                                                                 |
| --------------- | --------------------------------------------- | -------------------------------------------------------------------- |
| Reminder digest | pg-boss `reminder-digest-user`                | `services/notifications/reminder-dispatch.ts` → `reminder-digest.ts` |
| Trial ending    | Stripe `customer.subscription.trial_will_end` | `webhook-handlers/trial-ending.ts` → `sendTrialEndingEmail`          |
| Account deleted | pg-boss job, written with the deletion        | `services/me/account-cleanup.ts` → `sendAccountDeletedEmail`         |
| Share contact   | User API                                      | `domains/contacts/share.ts`                                          |
| Feedback        | User API                                      | `routes/me/feedback/` → `sendFeedbackEmail`                          |

## Idempotency rules

**Required** for automated sends (webhooks, cron, jobs). **Not required** for user-initiated one-shot actions.

### Reference: trial ending

Stripe may retry webhooks. Pattern:

1. Handler checks `subscriptions.trial_ending_email_sent_at`
2. Send email
3. Set `trial_ending_email_sent_at` before or after send (see [bondery-payments trial-ending-email](../../bondery-payments/references/trial-ending-email.md))

### Reminder digest

- **Per-occurrence dedup:** `reminder_sent_occurrences`, unique on user, person, date type, and occurrence date
- The job writes the rows after a successful send. A failed send writes nothing and throws, and pg-boss retries
- A crash between the send and the write can repeat an email. The `Message-ID` is the same for the same occurrences
- One failed user does not affect another: each user has one job

See [reminder-jobs.md](./reminder-jobs.md).

### Account deleted

The user row is gone when the email goes out, so the job holds the address and the language. The job is written in the transaction that deletes the user (ADR 0050). A failed send repeats for about a day, each try with the same `Message-ID`. pg-boss removes the job one hour after it ends. Do not log the address.

## Jobs vs HTTP

Production reminder path is **pg-boss only**. There is no internal HTTP route for reminder digests — do not reintroduce pg_cron → HTTP round-trips.

## New automated email checklist

- [ ] Dedup key defined (DB column, event-id table, or log)
- [ ] Webhook handler idempotent at route level too (see Stripe `stripe_webhook_events`)
- [ ] Graceful skip when SMTP unconfigured
- [ ] Locale resolved in API; template receives `copy` props
- [ ] Log failures with context; no PII in logs ([bondery-security](../../bondery-security/SKILL.md))

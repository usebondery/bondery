# Reminder jobs

Decision record: [ADR 0043](../../../../docs/adr/0043-important-date-reminders.mdx). Date rules: `@bondery/helpers/date` (`nextOccurrence`, `getReminderWindow`, `isReminderDue`). Do not write them again in SQL or in a client.

| Queue                    | Work                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `reminder-digest-hourly` | Sweep. Finds users whose send hour passed, queues one job each, moves the schedule |
| `reminder-digest-user`   | Sends one digest of the due occurrences that are not sent yet, then records them   |

## Rules

- A reminder is due when `notifyOn <= today <= occurrence`. "Today" is the local date of the user at run time.
- The sweep queues before it moves the schedule, so a crash skips nobody.
- A send failure retries with backoff. After the retries, the sweep of the next day tries again while the event is ahead.
- Without SMTP the sweep queues nothing, moves the schedules, and logs a warning.
- The remaining-days label comes from `Intl.RelativeTimeFormat` ("today", "tomorrow", "in 3 days"). Do not add day-count keys to the catalog.
- The catalog strings around the label must read correctly with "today": no preposition before `{{remainingLabel}}`.

## Files

| File                                                           | Role                        |
| -------------------------------------------------------------- | --------------------------- |
| `apps/api/src/lib/jobs/reminder-jobs.ts`                       | Queue names and retry rules |
| `apps/api/src/services/notifications/register-reminder-job.ts` | Workers                     |
| `apps/api/src/services/notifications/reminder-dispatch.ts`     | Sweep and user job          |
| `apps/api/src/services/notifications/reminder-digest.ts`       | Render and send             |

Tests: `pnpm run test:api:reminders`. It needs a real Postgres with the migrations and SQL functions applied.

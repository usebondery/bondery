# Atomic writes (ACID)

One API command is one database transaction. All of its writes commit, or none does.

Design record: `docs/adr/0049-atomic-api-writes.mdx`. It lists what is not on this rule yet.

## What ACID means here

| Letter          | Meaning                                   | What provides it in Bondery                                                                     | What breaks it                                                             |
| --------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **Atomicity**   | All writes of a command commit, or none   | `withSyncedWrite` or `runInTransaction`                                                         | Two `await db...` writes in a row with no transaction                      |
| **Consistency** | Every commit obeys the rules of the data  | Unique, foreign key, `NOT NULL` and `CHECK` constraints. A synced row commits with its log rows | A rule that only application code checks: two requests can both pass it    |
| **Isolation**   | Parallel commands do not corrupt a result | `READ COMMITTED` (the Postgres default) plus a row lock before a read that decides a write      | Read, decide, write without a lock. A transaction alone does not stop this |
| **Durability**  | A commit survives a crash                 | Postgres WAL with `synchronous_commit = on` (the default), and backups                          | An answer or a wake sent before the commit                                 |

Postgres gives these guarantees inside one transaction only. Object storage, Stripe, email and Redis are outside it. Order those steps by hand. See [Outside work](#outside-work).

## Choose the tool

| The command writes                                 | Use                                                                        |
| -------------------------------------------------- | -------------------------------------------------------------------------- |
| Any table in `SYNC_TABLE_KEYS`, even one statement | `withSyncedWrite` (the row and `sync_change_log` are two writes)           |
| Two or more statements, no synced table            | `runInTransaction`                                                         |
| One statement, no synced table                     | No transaction. One statement is already atomic, `createMany` too          |
| A counter or a claim                               | One conditional statement: `UPDATE ... WHERE`, or `INSERT ... ON CONFLICT` |

- `withSyncedWrite`: `apps/api/src/lib/sync/synced-write.ts`
- `runInTransaction`: `apps/api/src/lib/sync/run-in-transaction.ts`

Do not call `prisma.$transaction`: these two wrappers open every transaction in `apps/api`.

Reads that must agree with each other: `runInTransaction(prisma, fn, { isolationLevel: "RepeatableRead" })`. Every read in `fn` then sees the same data. Only the call that opens the transaction can set the level. Prisma ignores it on a joined transaction without an error, so the wrapper throws.

Biome enforces four rules (`biome/plugins/`):

| Rule                            | Error                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| `no-unsynced-sync-table-write`  | A write to a synced table in a file with no `withSyncedWrite` call and no `SyncedWrite` parameter |
| `no-root-client-in-transaction` | A query on `prisma`, `db` or `domainDb(ctx)` inside a transaction callback                        |
| `no-route-db-write`             | A Prisma write in `apps/api/src/routes/`                                                          |
| `no-direct-transaction`         | A direct `$transaction` call in `apps/api/src`, outside the wrapper                               |

**Two transactions in a row are not atomic.** `await createContact(ctx, ...)` and then `await addToGroup(ctx, ...)` commit separately: a failure in the second leaves the contact without its group, and lint cannot see it. Open one `withSyncedWrite` and call both with `{ ...ctx, db: sw.db }`, so that they join it.

## The pattern

Three steps: prepare, write, then act.

```typescript
export async function renameTag(ctx: DomainContext, tagId: string, input: { label: string }) {
  // 1. Prepare: validate, parse, geocode, upload. No database write.
  const label = input.label.trim();

  // 2. Write: database work only, all of it on sw.db.
  const { serverSequence, value: row } = await withSyncedWriteResult(ctx, async (sw) => {
    const [updated] = await sw.db.tag.updateManyAndReturn({
      data: { label },
      where: { id: tagId, userId: sw.userId },
    });
    if (!updated) {
      throw new DomainError("Tag not found", 404, "tag_not_found");
    }
    sw.touch("tags", [tagId]);
    return updated;
  }).catch((error: unknown) => {
    // Map a database error here, after the rollback.
    if (isUniqueViolation(error)) {
      throw conflict("Tag label already exists", "tag_label_exists", error);
    }
    throw error;
  });

  // 3. Act: analytics, file deletes and refreshes go here, through runAfterCommit.
  return { serverSequence: serverSequence ?? 0, tag: toTagDto(row) };
}
```

`sw.touch` marks a created or changed row. `sw.remove` marks a deleted row. Before the commit, the helper reads the touched rows back and writes the log. You do not build the change list.

## Rules inside the transaction

1. **Use `sw.db` for every read and write.** A write on the root `prisma` or `db` client commits by itself and stays after a rollback. TypeScript does not catch this. Biome catches a query written in the callback, not a root client passed to a helper.
2. **Pass the transaction down.** A helper that writes takes the client as a parameter. To call another command, pass `{ ...ctx, db: sw.db }`. It then joins this transaction.
3. **Do no outside work.** No geocoding, storage, Stripe, email or HTTP. The transaction holds a connection and row locks, and it stops after 15 seconds.
4. **Throw to undo.** Do not return an error object after a write: a normal return commits.
5. **Do not catch a database error and continue.** After one failed statement, Postgres refuses every later one. Use `skipDuplicates` or `ON CONFLICT` for an expected duplicate. Map the error outside the transaction.
6. **Do not trust `upsert` with parallel first writes.** Through our client, Prisma sends a `SELECT` and then an `INSERT` (query log, 2026-12-29). Two parallel calls can both insert, and one gets `P2002`. Use `createMany` with `skipDuplicates`, then read or update the row.
7. **After `skipDuplicates`, read the real id.** A skipped row can exist under another id. A child row that uses your id then fails on its foreign key.
8. **Use `updateMany` for a row that another command can delete.** `update` throws when the row is gone, and that undoes everything.
9. **Await statements one after another.** They share one connection, so `Promise.all` gains nothing. `Promise.allSettled` hides a failed transaction.

## Isolation: lock before you decide

If a value that you read decides what you write, lock the row first.

```typescript
const [person] = await sw.db.$queryRaw<{ updated_at: Date }[]>`
  SELECT updated_at FROM people
  WHERE id = ${personId}::uuid AND user_id = ${sw.userId}::uuid
  FOR UPDATE
`;
// Compare person.updated_at with baseUpdatedAt here, then write.
```

Measured on 2026-12-29 with two parallel edits from the same base version, 20 rounds: without the lock, both edits were applied in 20 of 20. With it, in 0 of 20.

- Lock more than one row in `id` order (`ORDER BY id FOR UPDATE`). Two commands that lock in a different order can deadlock.
- A lock cannot stop a duplicate insert, because the row does not exist yet. Use a unique constraint.
- Do not raise the isolation level. The ADR gives the reason.

## Consistency: let Postgres refuse

A rule that must always hold needs a constraint. A `findFirst` before a `create` is a hint for a good error message, not a guarantee. Add the constraint, catch the unique violation outside the transaction, and answer `409`.

## Outside work

| Work                                         | When                                                      | If it fails                                    |
| -------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------- |
| Geocode, parse, download                     | Before the transaction                                    | The command fails or goes on without the value |
| Slow work for many rows, such as map pins    | A queue row in the same transaction, and a pg-boss worker | The row stays pending and is tried again       |
| Upload a file that a row will use            | Before the transaction                                    | The command fails, and no row changed          |
| Delete a file that no row uses               | After the commit                                          | Log it. The command stays successful           |
| Wake phones                                  | After the commit. `withSyncedWrite` does it               | Nothing is lost: the phone pulls the log later |
| Analytics, recommendation refresh            | `runAfterCommit`                                          | Log it                                         |
| Work that must happen, such as a Stripe call | After the commit, in a pg-boss job that is safe to repeat | pg-boss retries it                             |

**Queue row:** write the work into a table in the same transaction as the data, then wake the worker after the commit. A sweep finds rows whose wake-up got lost. Keep "the service said no" apart from "the service gave no answer": only the first one ends the work. Example: `apps/api/src/domains/contacts/address-pins/`, ADR 0050.

`runAfterCommit` and `awaitOrRunAfterCommit` are in `apps/api/src/domains/_shared/after-commit.ts`. Inside a joined transaction they wait for the outer commit.

## Retries

A client that gets no answer sends the request again. The claim that stops a second run must commit with the work.

- **Sync push:** insert the receipt first in the same transaction, with `skipDuplicates`. A parallel copy waits on that row and then answers `duplicate`. Fill in the result before the commit.
- **Server fault:** answer `5xx`. The phone keeps the change and sends it again. Never store or return `rejected` for a server fault, because the phone then drops the change.
- **Client fault:** answer `4xx`. A fault that repeats forever must not be a `5xx`, or it blocks the outbox. A duplicate id is `409`.
- **HTTP `Idempotency-Key`:** it stores the answer in a separate statement. See [idempotency-keys.md](./idempotency-keys.md).

## Test it

A command with more than one write needs a rollback test against real Postgres.

1. Make a late step fail, for example with a duplicate id in the last insert.
2. Assert that every table is as it was, and that `sync_change_log` has no new row.
3. If the command reads before it writes, run two copies in parallel. Assert that one wins and the other gets `409`.

Examples: `apps/api/src/lib/sync/synced-write.test.ts`, `apps/api/src/test/dav-carddav-write-rollback.test.ts`.

## Checklist

- [ ] The command is one transaction, or one statement. It does not call two writing functions one after another
- [ ] A write to a synced table uses `withSyncedWrite`
- [ ] Every query inside uses `sw.db` or the client that was passed in
- [ ] No network or storage call inside the transaction
- [ ] No database error is caught inside the transaction
- [ ] A read that decides a write locks the row first, in `id` order
- [ ] A rule that must always hold has a database constraint
- [ ] Side effects run after the commit
- [ ] A test proves the rollback

/** The transaction wrapper against real Postgres: isolation, rollback and joining. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { type PrismaClient, prisma } from "@bondery/db";
import { loadTestEnv } from "../../test/load-test-env.js";
import { runInTransaction } from "./run-in-transaction.js";

loadTestEnv();

const JOINED_ISOLATION_RE = /already in a transaction/u;
const LATE_FAILURE_RE = /late failure/u;

async function isolationOf(db: PrismaClient): Promise<string | undefined> {
  const [row] = await db.$queryRaw<{ level: string }[]>`
    SELECT current_setting('transaction_isolation') AS level
  `;
  return row?.level;
}

describe("runInTransaction (real Postgres)", () => {
  const userIds: string[] = [];

  function newUser() {
    const id = randomUUID();
    userIds.push(id);
    return { email: `run-in-tx-${id}@example.test`, id };
  }

  after(async () => {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("uses READ COMMITTED unless the caller asks for another level", async () => {
    assert.equal(await runInTransaction(prisma, isolationOf), "read committed");
    assert.equal(
      await runInTransaction(prisma, isolationOf, { isolationLevel: "RepeatableRead" }),
      "repeatable read",
    );
  });

  it("gives every read the same snapshot with RepeatableRead", async () => {
    const user = newUser();
    const counts = await runInTransaction(
      prisma,
      async (tx) => {
        const first = await tx.user.count({ where: { id: user.id } });
        // Another connection commits between the two reads.
        await createOutside(user);
        const second = await tx.user.count({ where: { id: user.id } });
        return [first, second];
      },
      { isolationLevel: "RepeatableRead" },
    );
    assert.deepEqual(counts, [0, 0]);
    assert.equal(await prisma.user.count({ where: { id: user.id } }), 1);
  });

  it("refuses an isolation level when it joins an open transaction", async () => {
    let ran = false;
    await assert.rejects(
      runInTransaction(prisma, (tx) =>
        runInTransaction(
          tx,
          () => {
            ran = true;
            return Promise.resolve();
          },
          { isolationLevel: "RepeatableRead" },
        ),
      ),
      JOINED_ISOLATION_RE,
    );
    assert.equal(ran, false);
  });

  it("rolls back a joined call together with its caller", async () => {
    const user = newUser();
    await assert.rejects(
      runInTransaction(prisma, async (tx) => {
        await runInTransaction(tx, (inner) => inner.user.create({ data: user }));
        throw new Error("late failure");
      }),
      LATE_FAILURE_RE,
    );
    assert.equal(await prisma.user.count({ where: { id: user.id } }), 0);
  });
});

/** A write on its own connection, outside every transaction of the test. */
function createOutside(user: { email: string; id: string }) {
  return prisma.user.create({ data: user });
}

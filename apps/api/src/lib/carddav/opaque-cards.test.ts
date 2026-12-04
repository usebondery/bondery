/**
 * Opaque (group) cards against real Postgres. Needs a migrated database. It runs in `test:api`.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type PrismaClient, prisma } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import { ensureAddressBook } from "./address-book.js";
import { withAddressBookLock } from "./address-book-lock.js";
import { getAddressBookState, getCardsByHrefs } from "./card-store.js";
import { deleteOpaqueCard, opaqueEtag, putOpaqueCard } from "./opaque-cards.js";
import { newUser, registerReconcileTestHooks } from "./reconcile-test-helpers.js";
import { renderCard } from "./render-card.js";

registerReconcileTestHooks();

const OPAQUE_ETAG_PATTERN = /^"[0-9a-f]{32}-o"$/u;

const GROUP_BODY = [
  "BEGIN:VCARD",
  "VERSION:3.0",
  "PRODID:-//Apple Inc.//iOS 18.1//EN",
  "N:Family;;;;",
  "FN:Family",
  "X-ADDRESSBOOKSERVER-KIND:group",
  "X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:11111111-1111-4111-8111-111111111111",
  "UID:group-family",
  "END:VCARD",
  "",
].join("\r\n");

async function newBook() {
  const { id } = await newUser();
  await ensureAddressBook(prisma, id);
  return id;
}

/** Runs `work` in one transaction under the address-book lock, as a route does. */
async function locked<T>(
  userId: string,
  work: (tx: PrismaClient, book: { id: string; revision: bigint }) => Promise<T>,
): Promise<T> {
  const result = await withAddressBookLock(
    userId,
    { lockTimeoutMs: 5000, transactionTimeoutMs: 30_000 },
    work,
  );
  assert.ok(result !== null, "address book exists");
  return result;
}

function put(userId: string, overrides: Partial<Parameters<typeof putOpaqueCard>[2]> = {}) {
  return locked(userId, (tx, book) =>
    putOpaqueCard(tx, book, {
      body: GROUP_BODY,
      href: "group-family.vcf",
      ifMatch: null,
      ifNoneMatch: null,
      uid: "group-family",
      ...overrides,
    }),
  );
}

describe("opaque cards", () => {
  it("creates a card, takes a revision and serves the body byte for byte", async () => {
    const userId = await newBook();
    const before = await getAddressBookState(userId);

    const result = await put(userId, { ifNoneMatch: "*" });

    assert.equal(result.status, "created");
    const state = await getAddressBookState(userId);
    assert.equal(state?.revision, (before?.revision ?? 0n) + 1n);
    const [card] = await getCardsByHrefs(state?.addressBookId as string, ["group-family.vcf"]);
    assert.equal(card?.kind, "opaque");
    assert.equal(card?.personId, null);
    assert.equal(card?.etag, opaqueEtag(GROUP_BODY));
    assert.match(card?.etag ?? "", OPAQUE_ETAG_PATTERN);
    const rendered = await renderCard(card as NonNullable<typeof card>, "3.0");
    assert.equal(rendered.body, GROUP_BODY);
    assert.equal(rendered.etag, card?.etag);
  });

  it("edits with the current ETag and takes another revision", async () => {
    const userId = await newBook();
    const created = await put(userId);
    assert.equal(created.status, "created");
    const body = GROUP_BODY.replace("FN:Family", "FN:Family and friends");

    const edited = await put(userId, {
      body,
      ifMatch: (created as { etag: string }).etag,
    });

    assert.equal(edited.status, "updated");
    const card = await prisma.carddavCard.findFirstOrThrow({ where: { userId } });
    assert.equal(card.rawVcard, body);
    assert.equal(card.etag, opaqueEtag(body));
    assert.equal(card.revision, (edited as { revision: bigint }).revision);
  });

  it("answers 412 for a missing or stale If-Match and for If-None-Match on an existing card", async () => {
    const userId = await newBook();
    await put(userId);

    assert.deepEqual(await put(userId, { body: `${GROUP_BODY}X` }), {
      precondition: "if-match",
      status: 412,
    });
    assert.deepEqual(await put(userId, { ifMatch: '"stale-o"' }), {
      precondition: "if-match",
      status: 412,
    });
    assert.deepEqual(await put(userId, { ifNoneMatch: "*" }), {
      precondition: "if-none-match",
      status: 412,
    });
    const card = await prisma.carddavCard.findFirstOrThrow({ where: { userId } });
    assert.equal(card.rawVcard, GROUP_BODY, "nothing was written");
  });

  it("accepts If-Match * on an existing card", async () => {
    const userId = await newBook();
    await put(userId, { ifNoneMatch: "*" });
    const edited = GROUP_BODY.replace("FN:Family", "FN:Kin");
    const result = await put(userId, { body: edited, ifMatch: "*" });
    assert.equal(result.status, "updated");
    const card = await prisma.carddavCard.findFirstOrThrow({ where: { userId } });
    assert.equal(card.rawVcard, edited);
  });

  it("answers 412 for If-None-Match that names the current ETag", async () => {
    const userId = await newBook();
    const created = await put(userId, { ifNoneMatch: "*" });
    const { etag } = created as { etag: string };
    assert.deepEqual(await put(userId, { ifMatch: etag, ifNoneMatch: etag }), {
      precondition: "if-none-match",
      status: 412,
    });
  });

  it("strips a control character before it stores the body", async () => {
    const userId = await newBook();
    const dirty = GROUP_BODY.replace("FN:Family", `FN:Family${String.fromCharCode(1)}`);
    const result = await put(userId, { body: dirty, ifNoneMatch: "*" });
    assert.equal(result.status, "created");
    const card = await prisma.carddavCard.findFirstOrThrow({ where: { userId } });
    assert.equal(card.rawVcard, GROUP_BODY);
    assert.equal(card.etag, opaqueEtag(GROUP_BODY));
  });

  it("strips a control character from a stored opaque body on render", async () => {
    const userId = await newBook();
    await put(userId, { ifNoneMatch: "*" });
    const dirty = GROUP_BODY.replace("FN:Family", `FN:Family${String.fromCharCode(1)}`);
    const stored = await prisma.carddavCard.findFirstOrThrow({ where: { userId } });
    await prisma.carddavCard.update({ data: { rawVcard: dirty }, where: { id: stored.id } });
    const state = await getAddressBookState(userId);
    const [card] = await getCardsByHrefs(state?.addressBookId as string, ["group-family.vcf"]);
    const rendered = await renderCard(card as NonNullable<typeof card>, "3.0");
    assert.equal(rendered.body.includes(String.fromCharCode(1)), false);
    assert.equal(rendered.body, GROUP_BODY);
  });

  it("answers 412 for If-Match on a card that does not exist", async () => {
    const userId = await newBook();
    assert.deepEqual(await put(userId, { ifMatch: '"x-o"' }), {
      precondition: "if-match",
      status: 412,
    });
  });

  it("keeps the revision when the device re-sends the same bytes", async () => {
    const userId = await newBook();
    const created = await put(userId);
    const revision = (await getAddressBookState(userId))?.revision;

    const again = await put(userId, { ifMatch: (created as { etag: string }).etag });

    assert.equal(again.status, "updated");
    assert.equal((await getAddressBookState(userId))?.revision, revision);
  });

  it("answers 507 for a body above the size cap", async () => {
    const userId = await newBook();
    const body = `${GROUP_BODY}${"X".repeat(CARDDAV_LIMITS.opaqueCardMaxBytes)}`;

    assert.deepEqual(await put(userId, { body }), { reason: "max-resource-size", status: 507 });
    assert.equal(await prisma.carddavCard.count({ where: { userId } }), 0);
  });

  it("answers 507 for the 201st live card and frees a slot on delete", async () => {
    const userId = await newBook();
    const book = await prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId } });
    await prisma.carddavCard.createMany({
      data: Array.from({ length: CARDDAV_LIMITS.maxOpaqueCards }, (_unused, index) => ({
        addressBookId: book.id,
        etag: `"seed-${index}-o"`,
        href: `seed-${index}.vcf`,
        kind: "opaque" as const,
        rawVcard: GROUP_BODY,
        revision: 1n,
        uid: `seed-${index}`,
        userId,
      })),
    });

    assert.deepEqual(await put(userId), { reason: "too-many-cards", status: 507 });

    const removed = await locked(userId, (tx, lockedBook) =>
      deleteOpaqueCard(tx, lockedBook, { href: "seed-0.vcf", ifMatch: '"seed-0-o"' }),
    );
    assert.equal(removed.status, "deleted");
    assert.equal((await put(userId)).status, "created");
  });

  it("answers 409 when another live card holds the UID", async () => {
    const userId = await newBook();
    await put(userId);

    const clash = await put(userId, { href: "other.vcf", ifNoneMatch: "*" });

    assert.deepEqual(clash, { reason: "no-uid-conflict", status: 409 });
    assert.equal(await prisma.carddavCard.count({ where: { userId } }), 1);
  });

  it("answers 409 when a person card holds the href", async () => {
    const userId = await newBook();
    const book = await prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId } });
    await prisma.carddavCard.create({
      data: {
        addressBookId: book.id,
        etag: '"person"',
        href: "group-family.vcf",
        kind: "person",
        revision: 1n,
        uid: "person-uid",
        userId,
      },
    });

    assert.deepEqual(await put(userId), { reason: "kind-mismatch", status: 409 });
  });

  it("turns a delete into a tombstone with a new revision", async () => {
    const userId = await newBook();
    const created = await put(userId);

    const removed = await locked(userId, (tx, book) =>
      deleteOpaqueCard(tx, book, {
        href: "group-family.vcf",
        ifMatch: (created as { etag: string }).etag,
      }),
    );

    assert.equal(removed.status, "deleted");
    const card = await prisma.carddavCard.findFirstOrThrow({ where: { userId } });
    assert.ok(card.deletedAt);
    assert.equal(card.rawVcard, null);
    assert.equal(card.revision, (removed as { revision: bigint }).revision);
    const state = await getAddressBookState(userId);
    assert.deepEqual(
      await getCardsByHrefs(state?.addressBookId as string, ["group-family.vcf"]),
      [],
    );
  });

  it("refuses a delete without a current If-Match and answers 404 for a missing card", async () => {
    const userId = await newBook();
    await put(userId);

    const noHeader = await locked(userId, (tx, book) =>
      deleteOpaqueCard(tx, book, { href: "group-family.vcf", ifMatch: null }),
    );
    const stale = await locked(userId, (tx, book) =>
      deleteOpaqueCard(tx, book, { href: "group-family.vcf", ifMatch: '"old-o"' }),
    );
    const missing = await locked(userId, (tx, book) =>
      deleteOpaqueCard(tx, book, { href: "nope.vcf", ifMatch: '"x-o"' }),
    );

    assert.deepEqual(noHeader, { precondition: "if-match", status: 412 });
    assert.deepEqual(stale, { precondition: "if-match", status: 412 });
    assert.deepEqual(missing, { status: 404 });
    assert.equal(
      (await prisma.carddavCard.findFirstOrThrow({ where: { userId } })).deletedAt,
      null,
    );
  });

  it("revives a tombstone at the same href and frees a tombstoned UID at another href", async () => {
    const userId = await newBook();
    const created = await put(userId);
    await locked(userId, (tx, book) =>
      deleteOpaqueCard(tx, book, {
        href: "group-family.vcf",
        ifMatch: (created as { etag: string }).etag,
      }),
    );

    const elsewhere = await put(userId, { href: "moved.vcf", ifNoneMatch: "*" });
    assert.equal(elsewhere.status, "created");
    const revived = await put(userId, { href: "group-family.vcf", uid: "second-uid" });
    assert.equal(revived.status, "created");

    const live = await prisma.carddavCard.findMany({ where: { deletedAt: null, userId } });
    assert.deepEqual(live.map((card) => card.href).toSorted(), ["group-family.vcf", "moved.vcf"]);
  });

  it("never reads a card of another user's address book", async () => {
    const owner = await newBook();
    const other = await newBook();
    await put(owner);

    const result = await put(other, { ifMatch: '"x-o"' });

    assert.equal(result.status, 412);
    assert.equal(await prisma.carddavCard.count({ where: { userId: other } }), 0);
  });
});

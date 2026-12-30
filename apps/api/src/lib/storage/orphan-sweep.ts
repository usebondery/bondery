/**
 * Nightly removal of stored files that no database row uses.
 *
 * Postgres and object storage cannot commit together. Bondery writes a file before the commit
 * that references it and deletes a file after the commit that drops the last reference
 * (docs/adr/0047). A crash or a storage failure between the two steps leaves an unused file, and
 * never a row without its file. This sweep removes those files, so a deleted contact's photo does
 * not stay behind.
 */
import { prisma } from "@bondery/db";
import { isValidUuid } from "@bondery/helpers/ids";
import type { FastifyBaseLogger } from "fastify";
import type { StorageObjectInfo } from "./adapter.js";
import {
  AVATARS_BUCKET,
  deleteStorageObjects,
  getStorage,
  LINKEDIN_LOGOS_BUCKET,
} from "./get-storage.js";

const HOUR_MS = 3_600_000;

/**
 * How old an unused file must be. An upload writes the file first and the row a moment later, and
 * a large import can take minutes between the two.
 */
const ORPHAN_MIN_AGE_MS = 6 * HOUR_MS;

const FILE_EXTENSION = ".jpg";

/** A stored file split into its parts: `{ownerId}/{entityId}.jpg`. */
interface OwnedFile {
  entityId: string;
  key: string;
  ownerId: string;
}

type FindUsedKeys = (files: readonly OwnedFile[]) => Promise<ReadonlySet<string>>;

interface OrphanSweepResult {
  bucket: string;
  deleted: number;
  scanned: number;
}

function parseOwnedFile(key: string): OwnedFile | null {
  const [ownerId, fileName, ...rest] = key.split("/");
  if (!(ownerId && fileName?.endsWith(FILE_EXTENSION)) || rest.length > 0) {
    return null;
  }
  const entityId = fileName.slice(0, -FILE_EXTENSION.length);
  return isValidUuid(ownerId) && entityId ? { entityId, key, ownerId } : null;
}

function distinctOwners(files: readonly OwnedFile[]): string[] {
  return [...new Set(files.map((file) => file.ownerId))];
}

async function findUsedAvatarKeys(files: readonly OwnedFile[]): Promise<ReadonlySet<string>> {
  const people = await prisma.people.findMany({
    select: { id: true, userId: true },
    where: {
      hasAvatar: true,
      id: { in: files.map((file) => file.entityId).filter(isValidUuid) },
    },
  });
  return new Set(people.map((person) => `${person.userId}/${person.id}${FILE_EXTENSION}`));
}

async function findUsedLogoKeys(files: readonly OwnedFile[]): Promise<ReadonlySet<string>> {
  const logoIds = [...new Set(files.map((file) => file.entityId))];
  const userId = { in: distinctOwners(files) };
  const [work, education] = await Promise.all([
    prisma.peopleWorkHistory.findMany({
      distinct: ["userId", "companyLinkedinId"],
      select: { companyLinkedinId: true, userId: true },
      where: { companyLinkedinId: { in: logoIds }, userId },
    }),
    prisma.peopleEducationHistory.findMany({
      distinct: ["userId", "schoolLinkedinId"],
      select: { schoolLinkedinId: true, userId: true },
      where: { schoolLinkedinId: { in: logoIds }, userId },
    }),
  ]);
  return new Set([
    ...work.map((row) => `${row.userId}/${row.companyLinkedinId}${FILE_EXTENSION}`),
    ...education.map((row) => `${row.userId}/${row.schoolLinkedinId}${FILE_EXTENSION}`),
  ]);
}

async function hasKnownOwner(files: readonly OwnedFile[]): Promise<boolean> {
  const user = await prisma.user.findFirst({
    select: { id: true },
    where: { id: { in: distinctOwners(files) } },
  });
  return user !== null;
}

function filesOldEnough(page: readonly StorageObjectInfo[], cutoff: number): OwnedFile[] {
  return page
    .filter((object) => object.lastModified.getTime() < cutoff)
    .map((object) => parseOwnedFile(object.key))
    .filter((file): file is OwnedFile => file !== null);
}

/**
 * Sweep one bucket.
 *
 * Nothing is deleted until the bucket shows a file of a user that this database knows. A database
 * that knows none of the owners is most likely the wrong one, for example an empty database
 * connected to an existing bucket, and every photo would look unused.
 */
async function sweepBucket(
  bucket: string,
  findUsedKeys: FindUsedKeys,
  cutoff: number,
  log: FastifyBaseLogger,
): Promise<OrphanSweepResult> {
  let deleted = 0;
  let scanned = 0;
  let isOurBucket = false;
  let held: string[] = [];

  for await (const page of getStorage().listPages(bucket)) {
    scanned += page.length;
    const files = filesOldEnough(page, cutoff);
    if (files.length === 0) {
      continue;
    }
    isOurBucket ||= await hasKnownOwner(files);
    const used = await findUsedKeys(files);
    held.push(...files.filter((file) => !used.has(file.key)).map((file) => file.key));

    if (isOurBucket) {
      await deleteStorageObjects(bucket, held);
      deleted += held.length;
      held = [];
    }
  }

  if (held.length > 0) {
    log.error(
      { bucket, unusedFiles: held.length },
      "File sweep deleted nothing: no file in this bucket belongs to a user in the database. Check that the database and the storage belong together",
    );
  }
  return { bucket, deleted, scanned };
}

/** Delete every unused avatar and logo. A failure in one bucket does not skip the other. */
async function runOrphanedFileSweep(
  log: FastifyBaseLogger,
  now: Date = new Date(),
): Promise<OrphanSweepResult[]> {
  const cutoff = now.getTime() - ORPHAN_MIN_AGE_MS;
  const outcomes = await Promise.allSettled([
    sweepBucket(AVATARS_BUCKET, findUsedAvatarKeys, cutoff, log),
    sweepBucket(LINKEDIN_LOGOS_BUCKET, findUsedLogoKeys, cutoff, log),
  ]);

  const results: OrphanSweepResult[] = [];
  const failures: unknown[] = [];
  for (const outcome of outcomes) {
    if (outcome.status === "fulfilled") {
      results.push(outcome.value);
    } else {
      failures.push(outcome.reason);
    }
  }
  log.info({ results }, "Unused file sweep complete");
  if (failures.length > 0) {
    throw new AggregateError(failures, "Unused file sweep failed");
  }
  return results;
}

export type { OrphanSweepResult };
export { runOrphanedFileSweep };

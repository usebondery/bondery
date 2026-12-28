import type { PrismaClient } from "@bondery/db";
import type { FastifyBaseLogger } from "fastify";
import { discardStorageObjects, LINKEDIN_LOGOS_BUCKET } from "../storage/get-storage.js";

async function linkedinIdsForPeople(
  db: PrismaClient,
  userId: string,
  personIds: string[],
): Promise<string[]> {
  if (personIds.length === 0) {
    return [];
  }

  const linkedinRows = await db.peopleLinkedin.findMany({
    select: { id: true },
    where: { personId: { in: personIds }, userId },
  });
  const linkedinIds = linkedinRows.map((row) => row.id);

  if (linkedinIds.length === 0) {
    return [];
  }

  return linkedinIds;
}

export async function collectLinkedInLogoIds(
  db: PrismaClient,
  userId: string,
  personIds: string[],
): Promise<string[]> {
  if (personIds.length === 0) {
    return [];
  }

  const linkedinIds = await linkedinIdsForPeople(db, userId, personIds);
  if (linkedinIds.length === 0) {
    return [];
  }

  const [workRows, eduRows] = await Promise.all([
    db.peopleWorkHistory.findMany({
      select: { companyLinkedinId: true },
      where: {
        companyLinkedinId: { not: null },
        peopleLinkedinId: { in: linkedinIds },
        userId,
      },
    }),
    db.peopleEducationHistory.findMany({
      select: { schoolLinkedinId: true },
      where: {
        peopleLinkedinId: { in: linkedinIds },
        schoolLinkedinId: { not: null },
        userId,
      },
    }),
  ]);

  const ids = new Set<string>();
  for (const row of workRows) {
    if (row.companyLinkedinId) {
      ids.add(row.companyLinkedinId);
    }
  }
  for (const row of eduRows) {
    if (row.schoolLinkedinId) {
      ids.add(row.schoolLinkedinId);
    }
  }
  return Array.from(ids);
}

/** The candidates that no work or education entry of the user references any more. */
export async function findUnreferencedLinkedInLogoIds(
  db: PrismaClient,
  userId: string,
  candidateIds: string[],
): Promise<string[]> {
  if (candidateIds.length === 0) {
    return [];
  }

  const [workRows, eduRows] = await Promise.all([
    db.peopleWorkHistory.findMany({
      select: { companyLinkedinId: true },
      where: { companyLinkedinId: { in: candidateIds }, userId },
    }),
    db.peopleEducationHistory.findMany({
      select: { schoolLinkedinId: true },
      where: { schoolLinkedinId: { in: candidateIds }, userId },
    }),
  ]);

  const stillReferenced = new Set<string>();
  for (const row of workRows) {
    if (row.companyLinkedinId) {
      stillReferenced.add(row.companyLinkedinId);
    }
  }
  for (const row of eduRows) {
    if (row.schoolLinkedinId) {
      stillReferenced.add(row.schoolLinkedinId);
    }
  }

  return candidateIds.filter((id) => !stillReferenced.has(id));
}

/** Delete logo files after the commit that removed their last reference. Never throws. */
export async function discardLinkedInLogoFiles(
  userId: string,
  linkedInIds: string[],
  log?: FastifyBaseLogger,
): Promise<void> {
  await discardStorageObjects(
    LINKEDIN_LOGOS_BUCKET,
    linkedInIds.map((id) => `${userId}/${id}.jpg`),
    log,
  );
}

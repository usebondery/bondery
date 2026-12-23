import type { PrismaClient } from "@bondery/db";
import { remapImportId } from "@bondery/helpers/ids";
import type { ExportPersonRecord, ImportTypeResult } from "@bondery/schemas";
import type { SyncChange } from "@bondery/schemas/sync";
import { canonicalHandleForPlatform } from "../../lib/contacts/canonical-handle.js";
import { fetchSyncTableRowsByIds } from "../../lib/data/prisma-sync.js";
import { emitSyncBatch } from "../../lib/sync/emit-change.js";
import type { DomainContext } from "../_shared/context.js";
import { syncEmitMetaFromContext } from "../_shared/context.js";

const WRITE_CHUNK_SIZE = 500;
const SYNC_EMIT_CHUNK_SIZE = 20;

export function chunkArray<T>(items: T[], size: number): T[][] {
  if (items.length === 0) {
    return [];
  }
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

export function asDate(value: string): Date {
  return new Date(value);
}

export function asDateOrNull(value: string | null): Date | null {
  return value ? new Date(value) : null;
}

export function canonicalImportSocialRows(
  people: ExportPersonRecord[],
  userId: string,
  remapPersonId: (sourceId: string) => string,
) {
  return people.flatMap((person) =>
    person.socials.flatMap((social) => {
      const handle = canonicalHandleForPlatform(social.platform, social.handle);
      if (!handle) {
        return [];
      }
      return [
        {
          connectedAt: asDateOrNull(social.connectedAt),
          createdAt: asDate(social.createdAt),
          handle,
          id: remapImportId({ sourceId: social.id, table: "people_socials", userId }),
          personId: remapPersonId(person.id),
          platform: social.platform,
          updatedAt: asDate(social.updatedAt),
          userId,
        },
      ];
    }),
  );
}

export function typeResult(
  attempted: number,
  inserted: number,
  extraSkipped = 0,
): ImportTypeResult {
  return { inserted, skipped: attempted - inserted + extraSkipped };
}

export function isValidLatLng(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export async function createManyCounted<T>(
  rows: T[],
  write: (chunk: T[]) => Promise<{ count: number }>,
): Promise<number> {
  if (rows.length === 0) {
    return 0;
  }
  let inserted = 0;
  for (const chunk of chunkArray(rows, WRITE_CHUNK_SIZE)) {
    const result = await write(chunk);
    inserted += result.count;
  }
  return inserted;
}

export async function createManyReturning<T, R>(
  rows: T[],
  write: (chunk: T[]) => Promise<R[]>,
): Promise<R[]> {
  if (rows.length === 0) {
    return [];
  }
  const created: R[] = [];
  for (const chunk of chunkArray(rows, WRITE_CHUNK_SIZE)) {
    created.push(...(await write(chunk)));
  }
  return created;
}

export async function setGisPoint(
  db: PrismaClient,
  point: {
    id: string;
    latitude: number;
    longitude: number;
    table: "people" | "people_addresses";
    userId: string;
  },
): Promise<void> {
  const { id, latitude, longitude, table, userId } = point;
  const ewkt = `SRID=4326;POINT(${longitude} ${latitude})`;
  if (table === "people") {
    await db.$executeRaw`
      UPDATE people
      SET "gisPoint" = ST_GeogFromText(${ewkt})
      WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
    `;
    return;
  }
  await db.$executeRaw`
    UPDATE people_addresses
    SET "gisPoint" = ST_GeogFromText(${ewkt})
    WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
  `;
}

export function upsertChange(table: SyncChange["table"], row: Record<string, unknown>): SyncChange {
  const id = String(row["id"]);
  return { entityId: id, operation: "update", table, value: row };
}

/**
 * Change rows for people read back from the database, in bootstrap shape. Photos, geocoding
 * and raw SQL change a person after the insert returns, so the insert result would be stale.
 */
export async function readBackPeopleChanges(
  db: PrismaClient,
  userId: string,
  personIds: string[],
): Promise<SyncChange[]> {
  const changes: SyncChange[] = [];
  for (const chunk of chunkArray(personIds, WRITE_CHUNK_SIZE)) {
    const rows = await fetchSyncTableRowsByIds(db, "people", userId, {
      column: "id",
      values: chunk,
    });
    changes.push(...rows.map((row) => upsertChange("people", row)));
  }
  return changes;
}

export async function emitSyncChunks(
  ctx: DomainContext,
  db: PrismaClient,
  changes: SyncChange[],
): Promise<void> {
  for (const chunk of chunkArray(changes, SYNC_EMIT_CHUNK_SIZE)) {
    await emitSyncBatch(ctx.user.id, chunk, syncEmitMetaFromContext(ctx), db);
  }
}

import type { FastifyBaseLogger } from "fastify";
import logger from "../platform/logger.js";
import { mapInBatches } from "../platform/map-in-batches.js";
import type { StorageAdapter } from "./adapter.js";
import { S3Storage } from "./s3.js";

const TRAILING_SLASHES_PATTERN = /\/+$/u;

/** How many delete requests run at the same time. */
const DELETE_CONCURRENCY = 25;

let storageAdapter: StorageAdapter | null = null;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function createStorageAdapter(): StorageAdapter {
  return new S3Storage({
    accessKeyId: requireEnv("BONDERY_PRIVATE_S3_ACCESS_KEY_ID"),
    endpoint: requireEnv("BONDERY_PRIVATE_S3_ENDPOINT"),
    publicBaseUrl: requireEnv("BONDERY_PUBLIC_STORAGE_URL"),
    region: requireEnv("BONDERY_PRIVATE_S3_REGION"),
    secretAccessKey: requireEnv("BONDERY_PRIVATE_S3_SECRET_ACCESS_KEY"),
  });
}

/** Shared storage adapter — SeaweedFS S3 gateway. */
export function getStorage(): StorageAdapter {
  if (!storageAdapter) {
    storageAdapter = createStorageAdapter();
  }
  return storageAdapter;
}

/** Test hook — inject a storage adapter (pass `null` to clear). */
export function setStorageForTests(adapter: StorageAdapter | null): void {
  storageAdapter = adapter;
}

/** Test hook — reset cached adapter between tests. */
export function resetStorageForTests(): void {
  storageAdapter = null;
}

export function getPublicStorageBaseUrl(): string {
  return requireEnv("BONDERY_PUBLIC_STORAGE_URL").replace(TRAILING_SLASHES_PATTERN, "");
}

export const AVATARS_BUCKET = "avatars";
export const LINKEDIN_LOGOS_BUCKET = "linkedin-logos";

/** Copy a storage object within the same bucket (get + put). */
export async function copyStorageObject(
  bucket: string,
  sourceKey: string,
  destKey: string,
  contentType?: string,
): Promise<void> {
  const storage = getStorage();
  const data = await storage.get(bucket, sourceKey);
  if (!data) {
    return;
  }

  await storage.put(bucket, destKey, data, { contentType });
}

/** Delete multiple storage keys, a bounded number at a time. Fails on the first error. */
export async function deleteStorageObjects(bucket: string, keys: string[]): Promise<void> {
  const storage = getStorage();
  await mapInBatches(keys, DELETE_CONCURRENCY, (key) => storage.delete(bucket, key));
}

/**
 * Delete files that no database row uses any more. Never throws.
 *
 * Call it after the commit that removed the last reference: the data change already happened, so
 * a storage failure must not turn it into an error for the user. A file that stays behind is
 * removed by the nightly `runOrphanedFileSweep`.
 */
export async function discardStorageObjects(
  bucket: string,
  keys: string[],
  log: Pick<FastifyBaseLogger, "warn"> = logger,
): Promise<void> {
  try {
    await deleteStorageObjects(bucket, keys);
  } catch (error) {
    log.warn(
      { bucket, err: error, fileCount: keys.length },
      "Could not delete unused files; the nightly sweep removes them",
    );
  }
}

/** List storage keys under a prefix folder. */
export async function listStorageKeys(bucket: string, prefix: string): Promise<string[]> {
  return getStorage().listKeys(bucket, prefix);
}

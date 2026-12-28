import type {
  StorageAdapter,
  StorageObjectInfo,
  StoragePutOptions,
} from "../lib/storage/adapter.js";

const LEADING_SLASHES_PATTERN = /^\/+/u;

function storageKey(bucket: string, key: string): string {
  return `${bucket}/${key.replace(LEADING_SLASHES_PATTERN, "")}`;
}

export function createMemoryStorage(options?: {
  get?: StorageAdapter["get"];
  listKeys?: StorageAdapter["listKeys"];
}): StorageAdapter & { modifiedAt: Map<string, Date>; objects: Map<string, Buffer> } {
  const objects = new Map<string, Buffer>();
  const modifiedAt = new Map<string, Date>();

  function keysUnder(bucket: string, prefix: string): string[] {
    const normalized = prefix.replace(/^\/+|\/+$/gu, "");
    const listPrefix = normalized ? `${bucket}/${normalized}/` : `${bucket}/`;
    return [...objects.keys()]
      .filter((key) => key.startsWith(listPrefix))
      .map((key) => key.slice(bucket.length + 1));
  }

  return {
    async delete(bucket, key) {
      objects.delete(storageKey(bucket, key));
    },
    async get(bucket, key) {
      if (options?.get) {
        return options.get(bucket, key);
      }
      return objects.get(storageKey(bucket, key)) ?? null;
    },
    getPublicUrl(bucket, key) {
      return `https://storage.test/${bucket}/${key.replace(LEADING_SLASHES_PATTERN, "")}`;
    },
    async listKeys(bucket, prefix) {
      if (options?.listKeys) {
        return options.listKeys(bucket, prefix);
      }
      return keysUnder(bucket, prefix);
    },
    async *listPages(bucket, prefix = "") {
      const page: StorageObjectInfo[] = [];
      for (const key of keysUnder(bucket, prefix)) {
        page.push({ key, lastModified: modifiedAt.get(storageKey(bucket, key)) ?? new Date() });
      }
      yield page;
    },
    modifiedAt,
    objects,
    async put(bucket, key, data, _opts?: StoragePutOptions) {
      objects.set(storageKey(bucket, key), data);
      modifiedAt.set(storageKey(bucket, key), new Date());
    },
  };
}

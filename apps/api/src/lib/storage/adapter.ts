export interface StoragePutOptions {
  contentType?: string;
}

/** One stored object, as a bucket listing reports it. */
export interface StorageObjectInfo {
  key: string;
  lastModified: Date;
}

export interface StorageAdapter {
  delete: (bucket: string, key: string) => Promise<void>;
  get: (bucket: string, key: string) => Promise<Buffer | null>;
  getPublicUrl: (bucket: string, key: string) => string;
  /** List object keys under a prefix folder (e.g. `userId` → `userId/contactId.jpg`). */
  listKeys: (bucket: string, prefix: string) => Promise<string[]>;
  /** Every object in the bucket, one page at a time, so a large bucket never sits in memory. */
  listPages: (bucket: string, prefix?: string) => AsyncIterable<StorageObjectInfo[]>;
  put: (bucket: string, key: string, data: Buffer, opts?: StoragePutOptions) => Promise<void>;
}

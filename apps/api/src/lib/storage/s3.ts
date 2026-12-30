import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import type { StorageAdapter, StorageObjectInfo, StoragePutOptions } from "./adapter.js";
import { createS3Client, type S3ConnectionConfig } from "./s3-client.js";

/**
 * Limits for one storage request, in milliseconds. The SDK sets none, so a storage server that
 * accepts connections but never answers would hold the API request open.
 */
const REQUEST_LIMITS = { connectionTimeout: 5000, socketTimeout: 30_000 } as const;

const LEADING_SLASHES_PATTERN = /^\/+/u;
const TRAILING_SLASH_PATTERN = /\/$/u;

function isStorageObjectMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const record = error as { Code?: string; name?: string };
  const code = record.Code ?? record.name;
  return code === "NoSuchKey" || code === "NoSuchBucket" || code === "NotFound";
}

async function streamToBuffer(body: unknown): Promise<Buffer> {
  if (!body) {
    return Buffer.alloc(0);
  }
  if (Buffer.isBuffer(body)) {
    return body;
  }
  if (body instanceof Uint8Array) {
    return Buffer.from(body);
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export type S3StorageConfig = S3ConnectionConfig & {
  publicBaseUrl: string;
};

export class S3Storage implements StorageAdapter {
  private readonly client: S3Client;
  private readonly config: S3StorageConfig;

  constructor(config: S3StorageConfig) {
    this.config = config;
    this.client = createS3Client(config, REQUEST_LIMITS);
  }

  async put(bucket: string, key: string, data: Buffer, opts?: StoragePutOptions): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Body: data,
        Bucket: bucket,
        ContentType: opts?.contentType,
        Key: key.replace(LEADING_SLASHES_PATTERN, ""),
      }),
    );
  }

  async get(bucket: string, key: string): Promise<Buffer | null> {
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key.replace(LEADING_SLASHES_PATTERN, ""),
        }),
      );
      return await streamToBuffer(response.Body);
    } catch (error) {
      if (isStorageObjectMissingError(error)) {
        return null;
      }
      throw error;
    }
  }

  async delete(bucket: string, key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: key.replace(LEADING_SLASHES_PATTERN, ""),
        }),
      );
    } catch (error) {
      if (isStorageObjectMissingError(error)) {
        return;
      }
      throw error;
    }
  }

  getPublicUrl(bucket: string, key: string): string {
    const normalizedKey = key.replace(LEADING_SLASHES_PATTERN, "");
    return `${this.config.publicBaseUrl.replace(TRAILING_SLASH_PATTERN, "")}/${bucket}/${normalizedKey}`;
  }

  async listKeys(bucket: string, prefix: string): Promise<string[]> {
    const keys: string[] = [];
    for await (const page of this.listPages(bucket, prefix)) {
      keys.push(...page.map((object) => object.key));
    }
    return keys;
  }

  async *listPages(bucket: string, prefix = ""): AsyncGenerator<StorageObjectInfo[]> {
    const normalizedPrefix = prefix.replace(/^\/+|\/+$/gu, "");
    let continuationToken: string | undefined;

    do {
      const response = await this.client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          ContinuationToken: continuationToken,
          Prefix: normalizedPrefix ? `${normalizedPrefix}/` : "",
        }),
      );

      const page: StorageObjectInfo[] = [];
      for (const object of response.Contents ?? []) {
        if (object.Key) {
          // An object without a date counts as new, so nothing treats it as old by mistake.
          page.push({ key: object.Key, lastModified: object.LastModified ?? new Date() });
        }
      }
      yield page;

      continuationToken = response.IsTruncated ? response.NextContinuationToken : undefined;
    } while (continuationToken);
  }
}

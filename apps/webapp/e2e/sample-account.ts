/** Fills a sample account from `packages/tests/sample-data`, for scripts that capture the app. */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";

const sampleZipPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../packages/tests/sample-data/bondery/bondery-sample-export.zip",
);

async function totalContacts(page: Page): Promise<number> {
  const response = await page.request.get("/api/contacts?limit=1&offset=0");
  expect(response.ok(), `GET /api/contacts -> HTTP ${response.status()}`).toBe(true);
  const body = (await response.json()) as { stats?: { totalContacts?: number } };
  const total = body.stats?.totalContacts;
  expect(typeof total, "contacts list response has stats.totalContacts").toBe("number");
  return total as number;
}

/** Headers of a same-origin BFF write (`/api/*`). The browser context adds the session cookie. */
export function apiHeaders(): Record<string, string> {
  return { "Idempotency-Key": randomUUID() };
}

/** Imports the Bondery sample export once. An account that has contacts stays as it is. */
export async function ensureSampleData(page: Page): Promise<number> {
  const existing = await totalContacts(page);
  if (existing > 0) {
    return existing;
  }

  const response = await page.request.post("/api/me/import", {
    headers: apiHeaders(),
    multipart: {
      file: {
        buffer: readFileSync(sampleZipPath),
        mimeType: "application/zip",
        name: "bondery-sample-export.zip",
      },
    },
    timeout: 180_000,
  });
  expect(
    response.ok(),
    `POST /api/me/import -> HTTP ${response.status()} ${await response.text()}`,
  ).toBe(true);

  const imported = await totalContacts(page);
  expect(imported, "contacts after sample import").toBeGreaterThan(0);
  return imported;
}

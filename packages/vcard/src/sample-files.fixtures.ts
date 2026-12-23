/**
 * Test helpers that read the committed sample exports through the shared fixture corpus.
 * Each file goes through `decodeContactFileBytes`, as the import route does, so a windows-1250
 * export reads correctly.
 */
import { readFile } from "node:fs/promises";
import { decodeContactFileBytes } from "@bondery/helpers/contact-file";
import { fixturePath } from "@bondery/test-fixtures/fixtures";
import type { ParsedVCard } from "#model.js";
import { parseVCards } from "#parse.js";

/** Reads a corpus file such as `outlook/contacts.vcf` and decodes it. */
export async function loadFixtureText(relativePath: string): Promise<string> {
  const bytes = new Uint8Array(await readFile(fixturePath(relativePath)));
  return decodeContactFileBytes(bytes).text;
}

/** Reads a vCard fixture and parses every card in it. */
export async function loadFixtureCards(relativePath: string): Promise<ParsedVCard[]> {
  return parseVCards(await loadFixtureText(relativePath));
}

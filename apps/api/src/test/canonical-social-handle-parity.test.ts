/**
 * Parity between canonicalSocialHandle and the SQL in the canonical social
 * handles migration. The migration drops its SQL function after the backfill,
 * so this test loads the function from the migration file into pg_temp.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { prisma } from "@bondery/db";
import { CANONICAL_SOCIAL_FIXTURES, canonicalSocialHandle } from "@bondery/helpers/socials";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const MIGRATION_PATH = fileURLToPath(
  new URL(
    "../../../../packages/db/prisma/migrations/20261224110000_canonical_social_handles/migration.sql",
    import.meta.url,
  ),
);
const FUNCTION_RE =
  /CREATE OR REPLACE FUNCTION canonical_social_handle\([\s\S]*?\nAS \$\$[\s\S]*?\n\$\$;/u;

function temporaryFunctionSql(): string {
  const match = readFileSync(MIGRATION_PATH, "utf8").match(FUNCTION_RE);
  assert.ok(match, "canonical_social_handle definition not found in the migration");
  return match[0].replace(
    "CREATE OR REPLACE FUNCTION canonical_social_handle(",
    "CREATE OR REPLACE FUNCTION pg_temp.canonical_social_handle(",
  );
}

describe("canonical social handle SQL parity", () => {
  after(async () => {
    await prisma.$disconnect();
  });

  it("matches the TypeScript helper for every SQL-covered fixture", async () => {
    const fixtures = CANONICAL_SOCIAL_FIXTURES.filter((fixture) => fixture.sqlCovered);
    assert.ok(fixtures.length > 0);
    const results = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(temporaryFunctionSql());
      const values: Array<string | null> = [];
      for (const fixture of fixtures) {
        const rows = await tx.$queryRaw<Array<{ handle: string | null }>>`
          SELECT pg_temp.canonical_social_handle(${fixture.platform}, ${fixture.input}) AS handle
        `;
        values.push(rows[0]?.handle ?? null);
      }
      await tx.$executeRawUnsafe("DROP FUNCTION pg_temp.canonical_social_handle(text, text)");
      return values;
    });
    for (const [index, fixture] of fixtures.entries()) {
      const label = `${fixture.platform}: ${JSON.stringify(fixture.input)}`;
      const tsValue = canonicalSocialHandle(fixture.platform, fixture.input);
      assert.equal(results[index], tsValue, label);
      assert.equal(tsValue, fixture.expected, label);
    }
  });
});

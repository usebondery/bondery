import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseEnv } from "node:util";
import { assertNoEnvProblems, type EnvProblem, findEnvProblems } from "#env/find-env-problems.js";
import { ENV_MANIFEST } from "#env/manifest-entries.js";
import { getRequiredVarsForTarget } from "#env/manifest-queries.js";

const BETTER_AUTH = "BONDERY_PRIVATE_BETTER_AUTH_SECRETS";
const OAUTH_SECRET = "BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET";
const POSTGRES_PASSWORD = "BONDERY_PRIVATE_POSTGRES_PASSWORD";
const S3_SECRET = "BONDERY_PRIVATE_S3_SECRET_ACCESS_KEY";
const SESSION_SECRET = "BONDERY_PRIVATE_WEBAPP_SESSION_SECRET";
const API_URL = "BONDERY_PUBLIC_API_URL";

const STRONG = "0123456789abcdef".repeat(4);
const OTHER_STRONG = "fedcba9876543210".repeat(4);

const URLS = {
  BONDERY_PUBLIC_API_URL: "https://api.acme.test",
  BONDERY_PUBLIC_STORAGE_URL: "https://storage.acme.test",
  BONDERY_PUBLIC_WEBAPP_URL: "https://app.acme.test",
  BONDERY_PUBLIC_WEBSITE_URL: "https://acme.test",
};

const VALID_API_ENV: Record<string, string> = {
  ...Object.fromEntries(getRequiredVarsForTarget("api", "production").map((key) => [key, STRONG])),
  ...URLS,
  [BETTER_AUTH]: `1:${STRONG}`,
};

function check(env: Record<string, string | undefined>, environment = "production"): EnvProblem[] {
  return findEnvProblems({ env: { ...VALID_API_ENV, ...env }, environment, target: "api" });
}

/** The problems without their text, which other tests cover. */
function summary(problems: readonly EnvProblem[]): string[] {
  return problems.map(({ name, reason, severity }) => `${name} ${reason} ${severity}`);
}

function exampleOf(name: string): string {
  const entry = ENV_MANIFEST.find((candidate) => candidate.canonical === name);
  const example = entry?.deployExample?.value ?? entry?.exampleValue;
  assert.ok(example, `${name} must have an example value`);
  return example;
}

describe("findEnvProblems", () => {
  it("accepts valid production settings", () => {
    assert.deepEqual(check({}), []);
  });

  it("lists every missing setting of an empty environment", () => {
    for (const target of ["api", "webapp", "website"] as const) {
      const problems = findEnvProblems({ env: {}, environment: "production", target });
      assert.deepEqual(
        new Set(problems.map((problem) => problem.name)),
        new Set(getRequiredVarsForTarget(target, "production")),
      );
      assert.ok(problems.every((problem) => problem.reason === "missing"));
    }
  });

  it("requires nothing in tests", () => {
    assert.deepEqual(findEnvProblems({ env: {}, environment: "test", target: "api" }), []);
  });

  it("requires the keys of an enabled feature", () => {
    const names = ["BONDERY_PRIVATE_STRIPE_SECRET_KEY", "NOT_IN_THE_MANIFEST"];
    const problems = findEnvProblems({
      env: VALID_API_ENV,
      environment: "production",
      extraRequired: names,
      target: "api",
    });
    assert.deepEqual(
      problems.map((problem) => problem.name),
      names,
    );
  });

  it("refuses the shipped deploy example when nobody replaced its secrets", () => {
    const file = new URL("../../../../deploy/bondery/.env.example", import.meta.url);
    const problems = check({ ...parseEnv(readFileSync(file, "utf8")), ...URLS });
    const refused = problems.filter((problem) => problem.reason === "public-example");
    assert.deepEqual(
      new Set(summary(refused)),
      new Set([
        `${BETTER_AUTH} public-example error`,
        `${OAUTH_SECRET} public-example error`,
        `${SESSION_SECRET} public-example error`,
        `${S3_SECRET} public-example error`,
        "BONDERY_PRIVATE_SERVICE_SECRET public-example error",
        `${POSTGRES_PASSWORD} public-example warning`,
      ]),
    );
  });
});

describe("generated secrets", () => {
  it("refuses a public example and never prints it", () => {
    const example = exampleOf(OAUTH_SECRET);
    const problems = check({ [OAUTH_SECRET]: example });
    assert.deepEqual(summary(problems), [`${OAUTH_SECRET} public-example error`]);
    assert.equal(problems[0]?.message.includes(example), false);
  });

  it("refuses a value that is one character short and never prints it", () => {
    const short = "q".repeat(31);
    const problems = check({ [OAUTH_SECRET]: short });
    assert.deepEqual(summary(problems), [`${OAUTH_SECRET} too-short error`]);
    assert.equal(problems[0]?.message.includes(short), false);
  });

  it("checks a secret of another app when this process can see it", () => {
    assert.deepEqual(summary(check({ [SESSION_SECRET]: "short" })), [
      `${SESSION_SECRET} too-short error`,
    ]);
  });

  it("accepts an S3 key of 31 characters, which some providers create", () => {
    assert.deepEqual(check({ [S3_SECRET]: "K".repeat(31) }), []);
  });

  it("only warns about the example database password", () => {
    const problems = check({ [POSTGRES_PASSWORD]: exampleOf(POSTGRES_PASSWORD) });
    assert.deepEqual(summary(problems), [`${POSTGRES_PASSWORD} public-example warning`]);
  });

  it("allows examples and short values outside production", () => {
    const env = { [API_URL]: "http://localhost:3001", [OAUTH_SECRET]: "short" };
    assert.deepEqual(check(env, "development"), []);
  });
});

describe("versioned secrets", () => {
  const example = exampleOf(BETTER_AUTH);
  const exampleSecret = example.slice(example.indexOf(":") + 1);

  it("refuses the example as the current version, under any number, and says to keep it", () => {
    for (const value of [example, `7:${exampleSecret}`, `2:${exampleSecret},1:${STRONG}`]) {
      const problems = check({ [BETTER_AUTH]: value });
      assert.deepEqual(summary(problems), [`${BETTER_AUTH} public-example error`]);
      assert.ok(problems[0]?.message.includes("2:<new>,1:<old>"));
    }
  });

  it("only warns about the example as an older version, so the rotation can start", () => {
    assert.deepEqual(summary(check({ [BETTER_AUTH]: `2:${STRONG},1:${exampleSecret}` })), [
      `${BETTER_AUTH} public-example warning`,
    ]);
  });

  it("does not block a rotation away from a short secret", () => {
    assert.deepEqual(summary(check({ [BETTER_AUTH]: "1:short" })), [
      `${BETTER_AUTH} too-short error`,
    ]);
    assert.deepEqual(check({ [BETTER_AUTH]: `2:${STRONG},1:short` }), []);
  });

  it("accepts two strong versions", () => {
    assert.deepEqual(check({ [BETTER_AUTH]: `2:${STRONG},1:${OTHER_STRONG}` }), []);
  });
});

describe("public URLs", () => {
  it("refuses placeholders, local hosts and values that are not a web address", () => {
    const refused = [
      "https://api.example.com",
      "https://example.com",
      "http://localhost:3001",
      "http://api.localhost",
      "https://127.0.0.1",
      "http://[::1]:3001",
      "http://0.0.0.0:3001",
      "api.acme.test",
      "ftp://api.acme.test",
    ];
    for (const url of refused) {
      assert.deepEqual(summary(check({ [API_URL]: url })), [`${API_URL} invalid-url error`], url);
    }
  });

  it("accepts HTTP, a private address and a domain that only looks like the placeholder", () => {
    for (const url of [
      "http://bondery.lan",
      "http://192.168.1.20:3001",
      "https://notexample.com",
    ]) {
      assert.deepEqual(check({ [API_URL]: url }), [], url);
    }
  });
});

describe("assertNoEnvProblems", () => {
  it("throws one error with every problem", () => {
    const problems = check({ [API_URL]: "", [OAUTH_SECRET]: "short", [S3_SECRET]: "" });
    assert.equal(problems.length, 3);
    assert.throws(
      () => assertNoEnvProblems(problems),
      (error: Error) => problems.every((problem) => error.message.includes(problem.message)),
    );
  });

  it("returns the warnings when nothing stops the startup", () => {
    const problems = check({ [POSTGRES_PASSWORD]: exampleOf(POSTGRES_PASSWORD) });
    assert.deepEqual(assertNoEnvProblems(problems), problems);
  });
});

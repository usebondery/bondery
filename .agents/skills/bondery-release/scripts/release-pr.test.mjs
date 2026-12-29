import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  checkRelease,
  draftCandidate,
  draftProduction,
  findRisks,
  isReleaseVersion,
  notTestedOf,
  openBetaBoxesOf,
  releaseVersionOf,
} from "./release-pr-plan.mjs";

const readTemplate = (name) =>
  readFileSync(
    new URL(`../../../../.github/PULL_REQUEST_TEMPLATE/${name}`, import.meta.url),
    "utf8",
  ).replaceAll("\r\n", "\n");

const commit = (subject, paths = [], body = "") => ({
  body,
  files: paths.map((path) => ({ path, text: "" })),
  sha: "0123456789abcdef",
  subject,
});

const FIX = commit("fix(api): keep the photo (#12)", [], "- Not tested: a full bucket.");
const DEPS = commit("chore(deps): bump one package (#13)");
const DIRECT = commit("docs: fix a link");
const VERSION_CHANGE = { lines: ['  "version": "1.2.3-rc.2",'], path: "apps/api/package.json" };
const EARLIER = `## Risks and one-way steps

| Area | What happens | Can it be undone? | Do this first |
| ---- | ------------ | ----------------- | ------------- |
| Jobs (#5) | Deletes files | No | Backup |

## Test on beta

### Always

- [ ] Log in

### For this cut

- [x] #5: done
- [ ] #6: still open <!-- note -->

## Beta result
`;

/** Shows the whole text when a part is missing. */
const assertText = (text = "", part = "") =>
  assert.ok(text.includes(part), `"${part}" is not in:\n${text}`);

const check = (input) =>
  checkRelease({ body: "", changes: [], commits: [], version: "1.2.3-rc.2", ...input });

describe("release title", () => {
  it("reads candidates and production versions, and nothing else", () => {
    assert.equal(releaseVersionOf("chore: cut 1.2.3-rc.2 (one, two)"), "1.2.3-rc.2");
    assert.equal(releaseVersionOf("chore: cut 1.2.3"), "1.2.3");
    assert.equal(releaseVersionOf("chore: cut the noise"), null);
    assert.equal(releaseVersionOf("chore: cut 1.2.3-rc.0"), null);
    assert.equal(isReleaseVersion("1.2.3-rc.0"), false);
  });
});

describe("draftCandidate", () => {
  const text = draftCandidate({
    commits: [FIX, DEPS, DIRECT],
    earlierBodies: [EARLIER],
    previousTag: "v1.2.3-rc.1",
    template: readTemplate("release-candidate.md"),
  });

  it("lists every change in its group and drops empty groups", () => {
    assertText(text, "### Users will notice\n\n- Keep the photo (#12)");
    assertText(text, "### Dependencies\n\n- Bump one package (#13)");
    assertText(text, "### Internal\n\n- Fix a link (0123456)");
    assert.ok(!text.includes("### Security"));
    assertText(text, "compare/v1.2.3-rc.1...main");
  });

  it("turns gaps into beta tests and carries open boxes over", () => {
    assertText(text, "- [ ] #12: do this → expect this <!-- Not tested: a full bucket. -->");
    const [, open = ""] = text.split("### Still open from earlier RCs");
    assertText(open, "- [ ] #6: still open");
    assert.ok(!text.includes("#5: done"));
  });

  it("passes its own check", () => {
    assert.deepEqual(check({ body: text, commits: [FIX, DEPS, DIRECT] }), []);
  });
});

describe("draftProduction", () => {
  it("names the RC, the late changes and the risks of every RC", () => {
    const text = draftProduction({
      commits: [FIX],
      earlierBodies: [EARLIER, EARLIER],
      previousTag: "v1.2.3-rc.2",
      template: readTemplate("production-release.md"),
    });
    assertText(text, "Containers come from: <!-- v1.2.3-rc.2");
    const [, late = ""] = text.split("## Merged after the last RC");
    assertText(late, "- Keep the photo (#12)");
    assert.equal(text.split("| Jobs (#5) |").length, 2);
  });
});

describe("findRisks", () => {
  it("marks a migration that deletes rows, and leaves a harmless one open", () => {
    const path = (name) => `packages/db/prisma/migrations/${name}/migration.sql`;
    const rows = findRisks([
      {
        ...commit("fix: a (#1)"),
        files: [
          { path: path("1_delete"), text: 'DELETE FROM "tags";' },
          { path: path("2_add"), text: 'CREATE TABLE "a" ();' },
        ],
      },
    ]);
    assert.deepEqual(rows, [
      "| Migration (#1) | `1_delete` changes or deletes existing data | No | Database backup |",
      "| Migration (#1) | `2_add` |  |  |",
    ]);
  });

  it("finds settings, jobs and storage, and ignores other files", () => {
    const rows = findRisks([
      commit("feat: b (#2)", [
        "scripts/env/env-manifest.ts",
        "apps/api/src/lib/jobs/schedules.ts",
        "deploy/bondery/docker-compose.yml",
        "deploy/bondery/README.md",
        "apps/webapp/src/a.ts",
      ]),
    ]);
    assert.deepEqual(
      rows.map((row) => row.split(" (")[0]),
      ["| Settings", "| Scheduled jobs", "| Storage, database or proxy"],
    );
  });
});

describe("reading descriptions", () => {
  it("reads a line, a table and nothing", () => {
    assert.equal(notTestedOf("- Not tested: the app on a phone."), "the app on a phone.");
    assert.equal(
      notTestedOf("| Not tested | Why |\n| --- | --- |\n| A phone | - |\n| iOS | - |\n\nEnd"),
      "A phone; iOS",
    );
    assert.equal(notTestedOf("- Not tested: nothing known"), "");
    assert.equal(notTestedOf("- Automated: all"), "");
  });

  it("keeps open boxes only, without the ones that every RC repeats", () => {
    assert.deepEqual(openBetaBoxesOf(EARLIER.replaceAll("\n", "\r\n")), ["- [ ] #6: still open "]);
  });
});

describe("checkRelease", () => {
  it("fails for a missing pull request, also when only a longer number or a comment has it", () => {
    for (const body of ["", "- Keep the photo (#123)", "<!-- #12 -->"]) {
      assert.equal(check({ body, commits: [FIX] }).length, 1, body);
    }
    assert.deepEqual(check({ body: "(#12)", commits: [FIX] }), []);
  });

  it("accepts version lines and refuses any other change", () => {
    assert.deepEqual(check({ changes: [VERSION_CHANGE] }), []);
    assert.equal(check({ changes: [{ lines: ["x"], path: "apps/api/src/index.ts" }] }).length, 1);
    assert.equal(
      check({ changes: [{ lines: ['    "zod": "5.0.0",'], path: "package.json" }] }).length,
      1,
    );
  });

  it("allows the changelog in a production cut only", () => {
    const changes = [{ lines: ["- A fix"], path: "docs/changelog/1.2.3.mdx" }];
    assert.equal(check({ changes }).length, 1);
    assert.deepEqual(check({ changes, version: "1.2.3" }), []);
  });
});

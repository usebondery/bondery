/**
 * Contract tests for each section: the four outcomes of the §7.3 table, and drift reports.
 *
 * Each case builds a synthetic page that is in one state of the table, runs one section, and
 * checks the status, the error code and the hit list. Sections that read the page wait for
 * LinkedIn's lazy-loaded cards, so every case runs on a fake clock.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withFakeTimers } from "#linkedin/scrape/__fixtures__/memoryHost.js";
import {
  createHarness,
  FULL_DOM_PAGE,
  loadFixture,
  withoutSection,
} from "#linkedin/scrape/__fixtures__/sectionHarness.js";
import type { SectionResult, SectionScraper } from "#linkedin/scrape/contract.js";
import { bioSection } from "#linkedin/scrape/sections/bio.js";
import { educationSection } from "#linkedin/scrape/sections/education.js";
import { identitySection } from "#linkedin/scrape/sections/identity.js";
import { locationSection } from "#linkedin/scrape/sections/memberLocation.js";
import { workHistorySection } from "#linkedin/scrape/sections/workHistory.js";

const TOPCARD_KEY = 'componentkey="profile-refACoAAAZsyntheticDownId000000exampleTopcard"';
const ABOUT_KEY =
  'componentkey="profile-refACoAAAZsyntheticDownId000000exampleAboutTopLevelSection"';
const EXPERIENCE_KEY =
  'componentkey="profile-refACoAAAZsyntheticDownId000000exampleExperienceTopLevelSection"';
const EDUCATION_KEY =
  'componentkey="profile-refACoAAAZsyntheticDownId000000exampleEducationTopLevelSection"';
const TYPESETTING_RE = /typesetting tools/u;
/** A page that did not load: no heading at all. */
const BLANK_PAGE = "<!doctype html><html><body><main></main></body></html>";

async function run<T>(
  section: SectionScraper<T>,
  html: string,
  routes?: Parameters<typeof createHarness>[1],
): Promise<SectionResult<T>> {
  const { ctx } = createHarness(html, routes);
  return await withFakeTimers(() => section.scrape(ctx));
}

function cutSection(html: string, key: string): string {
  return withoutSection(html, `<section ${key}>`);
}

describe("identity section", () => {
  it("ok: the topcard has a name", async () => {
    const result = await run(identitySection, FULL_DOM_PAGE);
    assert.equal(result.status, "ok");
    assert.equal(result.source, "dom");
    assert.equal(result.value?.firstName, "Soraya");
    assert.ok(result.hits.includes("topcard"));
  });

  it("layout-drift: the page has a heading but the topcard markup changed", async () => {
    const result = await run(identitySection, FULL_DOM_PAGE.replace(TOPCARD_KEY, 'data-x="1"'));
    assert.equal(result.status, "layout-drift");
    assert.equal(result.error?.code, "selector-miss");
    assert.ok(result.hits.includes("h1"), "the heading that proves the page loaded is reported");
    assert.ok(!result.hits.includes("topcard"));
  });

  it("failed: the page did not load, so the name's presence is unknown", async () => {
    const result = await run(identitySection, BLANK_PAGE);
    assert.equal(result.status, "failed");
    assert.equal(result.error?.code, "unknown");
  });

  it("is never empty: a profile always has a name", () => {
    const { ctx } = createHarness(BLANK_PAGE);
    assert.notEqual(identitySection.presence(ctx), "absent");
  });
});

describe("location section", () => {
  it("ok: Voyager returns a location", async () => {
    const full = loadFixture("full");
    const result = await run(locationSection, full.html, full.routes);
    assert.equal(result.status, "ok");
    assert.equal(result.source, "voyager");
    assert.equal(result.value, "Lindenmouth, Eastmark, Norland");
  });

  it("empty: Voyager resolved the member and the member stores no location", async () => {
    const sparse = loadFixture("sparse");
    const { ctx } = createHarness(sparse.html, sparse.routes, sparse.handle);
    const result = await withFakeTimers(() => locationSection.scrape(ctx));
    assert.equal(result.status, "empty");
    assert.equal(result.error, undefined);
  });

  it("failed: Voyager gave nothing, so nothing says whether a location exists", async () => {
    const result = await run(locationSection, FULL_DOM_PAGE);
    assert.equal(result.status, "failed");
  });

  it("presence is unknown before Voyager answers and absent once it resolved the member", async () => {
    const sparse = loadFixture("sparse");
    const { ctx } = createHarness(sparse.html, sparse.routes, sparse.handle);
    assert.equal(locationSection.presence(ctx), "unknown");
    await withFakeTimers(() => locationSection.scrape(ctx));
    assert.equal(locationSection.presence(ctx), "absent");
  });

  it("is never layout-drift: the page has no independent location signal", async () => {
    for (const name of ["full", "sparse", "voyager-down"]) {
      const fixture = loadFixture(name);
      const { ctx } = createHarness(fixture.html, fixture.routes, fixture.handle);
      const result = await withFakeTimers(() => locationSection.scrape(ctx));
      assert.notEqual(result.status, "layout-drift", name);
    }
  });
});

describe("bio section", () => {
  it("ok: the About card has text", async () => {
    const result = await run(bioSection, FULL_DOM_PAGE);
    assert.equal(result.status, "ok");
    assert.equal(result.source, "dom");
    assert.match(result.value ?? "", TYPESETTING_RE);
  });

  it("empty: a loaded page with no About heading", async () => {
    const result = await run(bioSection, cutSection(FULL_DOM_PAGE, ABOUT_KEY));
    assert.equal(result.status, "empty");
    assert.equal(result.error, undefined);
  });

  it("layout-drift: the About heading is there but the card markup changed", async () => {
    const drifted = FULL_DOM_PAGE.replace(ABOUT_KEY, 'data-x="1"').replace(
      'data-testid="expandable-text-box"',
      'data-x="2"',
    );
    const result = await run(bioSection, drifted);
    assert.equal(result.status, "layout-drift");
    assert.equal(result.error?.code, "selector-miss");
    assert.deepEqual(result.hits, ["h2"], "only the heading matched");
  });

  it("ok on a German UI: the heading says Info, and the #about anchor still marks the card", async () => {
    const german = FULL_DOM_PAGE.replace(ABOUT_KEY, 'id="about"').replace(
      "<h2>About</h2>",
      "<h2>Info</h2>",
    );
    const { ctx } = createHarness(german);
    assert.equal(bioSection.presence(ctx), "present");
    const result = await withFakeTimers(() => bioSection.scrape(ctx));
    assert.equal(result.status, "ok");
  });

  it("layout-drift on a German UI: the #about anchor is there but no extractor reads the card", async () => {
    const drifted = FULL_DOM_PAGE.replace(ABOUT_KEY, 'id="about"')
      .replace("<h2>About</h2>", "<h2>Info</h2>")
      .replace('data-testid="expandable-text-box"', 'data-x="2"');
    const { ctx } = createHarness(drifted);
    assert.equal(bioSection.presence(ctx), "present");
    const result = await withFakeTimers(() => bioSection.scrape(ctx));
    assert.equal(result.status, "layout-drift");
  });

  it("failed: the page did not load, so the heading's absence proves nothing", async () => {
    const result = await run(bioSection, BLANK_PAGE);
    assert.equal(result.status, "failed");
  });
});

describe("workHistory section", () => {
  it("ok: the Experience card has entries", async () => {
    const result = await run(workHistorySection, FULL_DOM_PAGE);
    assert.equal(result.status, "ok");
    assert.equal(result.source, "dom");
    assert.equal(result.value?.length, 2);
    assert.ok(result.hits.includes("company-anchor"));
  });

  it("empty: a loaded page with no company anchors", async () => {
    const result = await run(workHistorySection, cutSection(FULL_DOM_PAGE, EXPERIENCE_KEY));
    assert.equal(result.status, "empty");
  });

  it("empty: company anchors only in a sidebar do not make the section present", async () => {
    const withSidebar = cutSection(FULL_DOM_PAGE, EXPERIENCE_KEY).replace(
      "</main>",
      `</main><aside><a href="https://www.linkedin.com/company/other-co/">Other Co</a></aside>`,
    );
    const nested = cutSection(FULL_DOM_PAGE, EXPERIENCE_KEY).replace(
      "</main>",
      `<aside><a href="https://www.linkedin.com/company/other-co/">Other Co</a></aside></main>`,
    );
    for (const html of [withSidebar, nested]) {
      const result = await run(workHistorySection, html);
      assert.equal(result.status, "empty");
    }
  });

  it("layout-drift: company anchors are there but the Experience card markup changed", async () => {
    const result = await run(
      workHistorySection,
      FULL_DOM_PAGE.replace(EXPERIENCE_KEY, 'data-x="1"'),
    );
    assert.equal(result.status, "layout-drift");
    assert.equal(result.error?.code, "selector-miss");
    assert.ok(result.hits.includes("company-anchor"), "the anchors that prove the section exists");
    assert.ok(!result.hits.includes("experience-top-level"), "the extractor selector that missed");
  });

  it("failed: the page did not load", async () => {
    const result = await run(workHistorySection, BLANK_PAGE);
    assert.equal(result.status, "failed");
  });
});

describe("education section", () => {
  it("ok: the Education card has entries", async () => {
    const result = await run(educationSection, FULL_DOM_PAGE);
    assert.equal(result.status, "ok");
    assert.equal(result.value?.[0]?.schoolName, "University of Westmarch");
    assert.ok(result.hits.includes("school-anchor"));
  });

  it("empty: a loaded page with no school anchors", async () => {
    const result = await run(educationSection, cutSection(FULL_DOM_PAGE, EDUCATION_KEY));
    assert.equal(result.status, "empty");
  });

  it("empty: school anchors only in a sidebar do not make the section present", async () => {
    const html = cutSection(FULL_DOM_PAGE, EDUCATION_KEY).replace(
      "</main>",
      `<aside><a href="https://www.linkedin.com/school/other-u/">Other U</a></aside></main>`,
    );
    const result = await run(educationSection, html);
    assert.equal(result.status, "empty");
  });

  it("layout-drift: school anchors are there but the Education card markup changed", async () => {
    const result = await run(educationSection, FULL_DOM_PAGE.replace(EDUCATION_KEY, 'data-x="1"'));
    assert.equal(result.status, "layout-drift");
    assert.ok(result.hits.includes("school-anchor"));
    assert.ok(!result.hits.includes("education-top-level"));
  });

  it("failed: the page did not load", async () => {
    const result = await run(educationSection, BLANK_PAGE);
    assert.equal(result.status, "failed");
  });
});

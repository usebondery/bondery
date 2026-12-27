/**
 * The request plan, one rule at a time. Each case starts from the golden full profile (one
 * `dash/profiles` response with everything inlined), removes one piece of data, and checks which
 * follow-up request the plan sends for it, and that it sends nothing else.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createMemoryHost,
  type VoyagerRoute,
  withFakeTimers,
} from "#linkedin/scrape/__fixtures__/memoryHost.js";
import { loadFixture } from "#linkedin/scrape/__fixtures__/sectionHarness.js";
import { scrapeLinkedInProfile } from "#linkedin/scrape/scrapeProfile.js";

type VoyagerRecord = {
  $type?: string;
  companyUrn?: string;
  entityUrn?: string;
  [key: string]: unknown;
};

const DASH = "dash/profiles";
const ENDPOINT_RE = /\/voyager\/api\/(?:identity\/dash|organization)\/(?<endpoint>[A-Za-z]+)/u;
const NORTHWIND_LOGO = "https://media.example.test/dom/northwind.png";

function logoOf(root: string): VoyagerRecord {
  return {
    vectorImage: {
      artifacts: [{ fileIdentifyingUrlPathSegment: "200.png", width: 200 }],
      rootUrl: root,
    },
  };
}

/** The full golden profile with `edit` applied to the records of its `dash/profiles` response. */
function variant(
  edit: (included: VoyagerRecord[]) => VoyagerRecord[],
  extraRoutes: VoyagerRoute[] = [],
) {
  const full = loadFixture("full");
  const routes = structuredClone(full.routes);
  const dash = routes.find((route) => route.match === DASH);
  assert.ok(dash, "the golden fixture has a dash/profiles route");
  const body = dash.body as { included: VoyagerRecord[] };
  body.included = edit(body.included);
  return { handle: full.handle, html: full.html, routes: [...routes, ...extraRoutes] };
}

async function scrape(fixture: ReturnType<typeof variant>) {
  const memory = createMemoryHost({ html: fixture.html, routes: fixture.routes });
  const profile = await withFakeTimers(() => scrapeLinkedInProfile(memory.host, fixture.handle));
  return { profile, requests: memory.requests };
}

const without = (
  included: VoyagerRecord[],
  isDropped: (record: VoyagerRecord) => boolean,
): VoyagerRecord[] => included.filter((record) => !isDropped(record));
const isPosition = (record: VoyagerRecord): boolean => record.$type?.endsWith(".Position") === true;

function kindsOf(requests: string[]): string[] {
  return requests.map((path) => {
    if (path.includes("/graphql")) {
      return "graphql";
    }
    const match = path.match(ENDPOINT_RE);
    return match?.groups?.["endpoint"] ?? path;
  });
}

describe("profile request plan", () => {
  it("sends one request for a profile that inlines everything", async () => {
    const { profile, requests } = await scrape(variant((included) => included));
    assert.deepEqual(kindsOf(requests), ["profiles"]);
    assert.equal(profile.educationHistory.length, 3);
    assert.equal(profile.workHistory.length, 5);
  });
});

describe("profile request plan: graphql", () => {
  const dropBio = (record: VoyagerRecord): VoyagerRecord => {
    const { multiLocaleSummary, summary, ...rest } = record;
    return rest;
  };
  const dropLocation = (record: VoyagerRecord): VoyagerRecord => {
    const { geoLocation, locationName, ...rest } = record;
    return rest;
  };
  const editProfile = (
    included: VoyagerRecord[],
    edit: (profile: VoyagerRecord) => VoyagerRecord,
  ): VoyagerRecord[] =>
    included.map((record) =>
      record.$type?.endsWith("identity.profile.Profile") ? edit(record) : record,
    );

  it("is skipped when the bio is present and the location is missing", async () => {
    const { requests } = await scrape(variant((i) => editProfile(i, dropLocation)));
    assert.deepEqual(kindsOf(requests), ["profiles"]);
  });

  it("is skipped when the location is present and the bio is missing", async () => {
    const { requests } = await scrape(variant((i) => editProfile(i, dropBio)));
    assert.deepEqual(kindsOf(requests), ["profiles"]);
  });

  it("runs when both are missing", async () => {
    const { requests } = await scrape(
      variant((i) => editProfile(i, (p) => dropLocation(dropBio(p)))),
    );
    assert.deepEqual(kindsOf(requests), ["profiles", "graphql"]);
  });

  it("supplies the location when dash/profiles has none", async () => {
    const graphqlProfile = {
      $type: "com.linkedin.voyager.dash.identity.profile.Profile",
      entityUrn: "urn:li:fsd_profile:ACoAAAZsyntheticFixtureId00example",
      geoLocation: { defaultLocalizedName: "Fernhill, Eastmark" },
      publicIdentifier: "maren-holloway-6b3d9f21",
    };
    const { profile } = await scrape(
      variant(
        (i) => editProfile(i, (p) => dropLocation(dropBio(p))),
        [{ body: { included: [graphqlProfile] }, match: "graphql" }],
      ),
    );
    assert.equal(profile.location, "Fernhill, Eastmark");
  });
});

describe("profile request plan: locationName", () => {
  it("is the location when geoLocation gives nothing", async () => {
    const { profile } = await scrape(
      variant((included) =>
        included.map((record) => {
          if (!record.$type?.endsWith("identity.profile.Profile")) {
            return record;
          }
          const { geoLocation, ...rest } = record;
          return { ...rest, locationName: "Marrowgate, Norland" };
        }),
      ),
    );
    assert.equal(profile.location, "Marrowgate, Norland");
  });
});

describe("profile request plan: positions", () => {
  it("are requested separately only when the response inlined none", async () => {
    const full = loadFixture("full");
    const dash = full.routes.find((route) => route.match === DASH);
    assert.ok(dash);
    const inlined = (dash.body as { included: VoyagerRecord[] }).included;
    const list = inlined.filter(
      (record) => isPosition(record) || record.entityUrn?.startsWith("urn:li:fsd_company:"),
    );
    const listed = variant(
      (included) => without(included, isPosition),
      [{ body: { included: list }, match: "profilePositions" }],
    );

    const { profile, requests } = await scrape(listed);

    assert.deepEqual(kindsOf(requests), ["profiles", "profilePositions"]);
    assert.equal(profile.workHistory.length, 5);
  });

  it("are not requested when the response inlined them", async () => {
    const { requests } = await scrape(variant((included) => included));
    assert.ok(requests.every((path) => !path.includes("profilePositions")));
  });

  it("come from PositionGroup records when the response nests them there", async () => {
    const grouped = variant((included) => [
      ...without(included, isPosition),
      {
        $type: "com.linkedin.voyager.dash.identity.profile.PositionGroup",
        entityUrn: "urn:li:fsd_profilePositionGroup:(ACoAAAZsyntheticFixtureId00example,2001)",
        name: "Quillmark Press",
        profilePositionInPositionGroup: {
          $type: "com.linkedin.restli.common.CollectionResponse",
          elements: [
            {
              $type: "com.linkedin.voyager.dash.identity.profile.Position",
              companyName: "Quillmark Press",
              companyUrn: "urn:li:fsd_company:900003",
              dateRange: { start: { month: 6, year: 2013 } },
              title: "Editorial Intern",
            },
          ],
        },
      },
    ]);

    const { profile, requests } = await scrape(grouped);

    assert.deepEqual(kindsOf(requests), ["profiles"]);
    assert.deepEqual(
      profile.workHistory.map((entry) => entry.title),
      ["Editorial Intern"],
    );
  });
});

describe("profile request plan: logos", () => {
  it("are requested only for a company the response left without one", async () => {
    const lookup: VoyagerRoute = {
      body: { included: [{ logo: logoOf("https://media.example.test/network/quillmark/") }] },
      match: ["dash/companies?q=entityUrn", "900003"],
    };
    const missing = variant(
      (included) => without(included, (record) => record.entityUrn === "urn:li:fsd_company:900003"),
      [lookup],
    );

    const { profile, requests } = await scrape(missing);

    assert.equal(requests.length, 2);
    assert.deepEqual(kindsOf(requests), ["profiles", "companies"]);
    assert.equal(
      profile.workHistory[3]?.companyLogoUrl,
      "https://media.example.test/network/quillmark/200.png",
    );
  });

  it("are taken from the page before any request when the page shows one", async () => {
    const { profile, requests } = await scrape(
      variant((included) =>
        without(included, (record) => record.entityUrn === "urn:li:fsd_company:900001"),
      ),
    );
    assert.deepEqual(kindsOf(requests), ["profiles"]);
    assert.equal(profile.workHistory[0]?.companyLogoUrl, NORTHWIND_LOGO);
  });

  it("come from a school record in the response", async () => {
    const { profile, requests } = await scrape(variant((included) => included));
    assert.deepEqual(kindsOf(requests), ["profiles"]);
    assert.equal(
      profile.educationHistory[1]?.schoolLogoUrl,
      "https://media.example.test/network/westmarch/200.png",
    );
  });
});

describe("profile request plan: educations", () => {
  it("ignore school records, which are not educations", async () => {
    const { profile } = await scrape(variant((included) => included));
    assert.deepEqual(
      profile.educationHistory.map((entry) => entry.schoolName),
      [
        "Halvorsen Institute of Technology",
        "University of Westmarch",
        "Westmarch Language Academy",
      ],
    );
  });

  it("look up a school name only when the response has none", async () => {
    const nameless = variant(
      (included) =>
        included.map((record) =>
          record.$type?.endsWith(".Education") && record.companyUrn
            ? { ...record, multiLocaleSchoolName: null }
            : record,
        ),
      [
        {
          body: { included: [{ name: "Westmarch Language Academy" }] },
          match: ["dash/companies?q=universalName", "universalName=700003"],
        },
      ],
    );

    const { profile, requests } = await scrape(nameless);

    assert.deepEqual(kindsOf(requests), ["profiles", "companies"]);
    assert.equal(profile.educationHistory[2]?.schoolName, "Westmarch Language Academy");
  });
});

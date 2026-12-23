import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type CardProjection, projectCard } from "@bondery/vcard";
import { decidePhoto, mergeFieldGroups } from "./merge.js";

function projection(overrides: Partial<Parameters<typeof projectCard>[0]> = {}): CardProjection {
  return projectCard({
    addresses: [],
    emails: [{ preferred: false, sortOrder: 0, type: "home", value: "ada@example.com" }],
    firstName: "Ada",
    headline: "Engineer @ Analytical",
    id: "person",
    importantDates: [],
    language: null,
    lastName: "Lovelace",
    middleName: null,
    phones: [{ preferred: false, prefix: "+420", sortOrder: 0, type: "home", value: "777123456" }],
    photoVersion: null,
    socials: [],
    tags: [],
    timezone: "Europe/Prague",
    ...overrides,
  });
}

const PHONE_EDIT = [
  { preferred: false, prefix: "+420", sortOrder: 0, type: "home" as const, value: "700000111" },
];

describe("mergeFieldGroups", () => {
  it("takes a group the device changed when Bondery kept the base", () => {
    const base = projection();
    const result = mergeFieldGroups(base, base, projection({ phones: PHONE_EDIT }));
    assert.deepEqual(result, { conflicts: [], take: ["phones"] });
  });

  it("keeps Bondery for a group the device left at the base", () => {
    const base = projection();
    const current = projection({ headline: "CTO @ Analytical" });
    const result = mergeFieldGroups(base, current, projection({ phones: PHONE_EDIT }));
    assert.deepEqual(result, { conflicts: [], take: ["phones"] });
  });

  it("lets the device win and reports the group when both sides changed it", () => {
    const base = projection();
    const current = projection({ phones: [{ ...PHONE_EDIT[0], value: "711111111" } as never] });
    const result = mergeFieldGroups(base, current, projection({ phones: PHONE_EDIT }));
    assert.deepEqual(result, { conflicts: ["phones"], take: ["phones"] });
  });

  it("writes nothing when the device and Bondery changed a group to the same value", () => {
    const base = projection();
    const changed = projection({ phones: PHONE_EDIT });
    assert.deepEqual(mergeFieldGroups(base, changed, changed), { conflicts: [], take: [] });
  });

  it("compares a base that came back from jsonb with a fresh projection", () => {
    const base = JSON.parse(JSON.stringify(projection())) as CardProjection;
    assert.deepEqual(mergeFieldGroups(base, projection(), projection()), {
      conflicts: [],
      take: [],
    });
  });

  it("takes a device timezone change", () => {
    const base = projection();
    const result = mergeFieldGroups(base, base, projection({ timezone: "America/New_York" }));
    assert.deepEqual(result, { conflicts: [], take: ["timezone"] });
  });

  it("does not take categories after they are pinned to the current projection", () => {
    const base = projection({ tags: [{ label: "VIP" }] });
    const current = projection({ tags: [{ label: "VIP" }] });
    const device = projection({ tags: [{ label: "Tampered" }] });
    device.categories = current.categories;
    const result = mergeFieldGroups(base, current, device);
    assert.equal(result.take.includes("categories"), false);
  });
});

describe("decidePhoto", () => {
  const same = { deviceHasPhoto: true, deviceMatchesStored: true };

  it("keeps the avatar when the device echoes the photo it received", () => {
    assert.equal(decidePhoto({ ...same, baseVersion: "v1", currentVersion: "v1" }), "keep");
  });

  it("stores a photo that differs from the stored avatar", () => {
    assert.equal(
      decidePhoto({
        baseVersion: "v1",
        currentVersion: "v1",
        deviceHasPhoto: true,
        deviceMatchesStored: false,
      }),
      "store",
    );
  });

  it("stores the first photo of a card that had none", () => {
    assert.equal(
      decidePhoto({
        baseVersion: null,
        currentVersion: null,
        deviceHasPhoto: true,
        deviceMatchesStored: false,
      }),
      "store",
    );
  });

  it("keeps the Bondery avatar when Bondery replaced it after the device last saw the card", () => {
    assert.equal(
      decidePhoto({
        baseVersion: "v1",
        currentVersion: "v2",
        deviceHasPhoto: true,
        deviceMatchesStored: false,
      }),
      "keep",
    );
  });

  it("removes the avatar when a card that had a photo has none", () => {
    assert.equal(
      decidePhoto({
        baseVersion: "v1",
        currentVersion: "v1",
        deviceHasPhoto: false,
        deviceMatchesStored: false,
      }),
      "remove",
    );
  });

  it("does nothing for a card that never had a photo", () => {
    assert.equal(
      decidePhoto({
        baseVersion: null,
        currentVersion: null,
        deviceHasPhoto: false,
        deviceMatchesStored: false,
      }),
      "keep",
    );
  });
});

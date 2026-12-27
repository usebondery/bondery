import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { repairDirectoryName, stripNameParentheticals, stripNameTitles } from "#name/name-utils.js";

describe("repairDirectoryName", () => {
  it("moves the real name out of the family slot when the given slot holds only titles", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "MSc", lastName: "Jan Novak" }), {
      firstName: "Jan",
      lastName: "Novak",
      middleName: null,
    });
  });

  it("treats several title tokens in the given slot as titles", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "Bc. MSc", lastName: "Jan Novak" }), {
      firstName: "Jan",
      lastName: "Novak",
      middleName: null,
    });
  });

  it("drops titles that trail the real name", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "MSc", lastName: "Jan Novak, Ph.D." }), {
      firstName: "Jan",
      lastName: "Novak",
      middleName: null,
    });
  });

  it("keeps a middle name found in the family slot", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "Ing.", lastName: "Jan Petr Novak" }), {
      firstName: "Jan",
      lastName: "Novak",
      middleName: "Petr",
    });
  });

  it("keeps an input middle name and drops title tokens from it", () => {
    assert.deepEqual(
      repairDirectoryName({ firstName: "MSc", lastName: "Jan Novak", middleName: "Petr" }),
      { firstName: "Jan", lastName: "Novak", middleName: "Petr" },
    );
    assert.deepEqual(
      repairDirectoryName({ firstName: "MSc", lastName: "Jan Novak", middleName: "Ph.D." }),
      { firstName: "Jan", lastName: "Novak", middleName: null },
    );
  });
});

describe("repairDirectoryName with a single family token", () => {
  it("uses the display name when the family slot holds one token", () => {
    assert.deepEqual(
      repairDirectoryName({
        displayName: "Bc. Jan Novak, MSc, Ph.D.",
        firstName: "MSc",
        lastName: "Novak",
      }),
      { firstName: "Jan", lastName: "Novak", middleName: null },
    );
  });

  it("uses the display name without any title affix flag", () => {
    assert.deepEqual(
      repairDirectoryName({
        displayName: "Jan Novak MSc",
        firstName: "MSc",
        hasTitleAffixes: false,
        lastName: "Novak",
      }),
      { firstName: "Jan", lastName: "Novak", middleName: null },
    );
  });

  it("erases the title in the given slot when the card has title affixes", () => {
    assert.deepEqual(
      repairDirectoryName({
        displayName: "Eva Svobodova",
        firstName: "MSc",
        hasTitleAffixes: true,
        lastName: "Novak",
      }),
      { firstName: "", lastName: "Novak", middleName: null },
    );
  });

  it("erases the title when the card has title affixes and no display name", () => {
    assert.deepEqual(
      repairDirectoryName({ firstName: "MSc", hasTitleAffixes: true, lastName: "Novak" }),
      { firstName: "", lastName: "Novak", middleName: null },
    );
  });

  it("keeps a given name that looks like a title when nothing confirms a repair", () => {
    // Google and iPhone write `N:Li;Ma;;;`. `Ma` is in the title list and there is no FN.
    assert.deepEqual(repairDirectoryName({ firstName: "Ma", lastName: "Li" }), {
      firstName: "Ma",
      lastName: "Li",
      middleName: null,
    });
    assert.deepEqual(repairDirectoryName({ firstName: "Doc", lastName: "Novak" }), {
      firstName: "Doc",
      lastName: "Novak",
      middleName: null,
    });
    assert.deepEqual(
      repairDirectoryName({
        displayName: "Ma Li",
        firstName: "Ma",
        hasTitleAffixes: false,
        lastName: "Li",
      }),
      { firstName: "Ma", lastName: "Li", middleName: null },
    );
  });

  it("keeps the single family token unchanged when there is no display name and no affixes", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "MSc", lastName: "Novak" }), {
      firstName: "MSc",
      lastName: "Novak",
      middleName: null,
    });
  });
});

describe("repairDirectoryName with Czech and Slovak titles", () => {
  const expected = { firstName: "Jan", lastName: "Novak", middleName: null };

  it("treats CSc. and the other Czech and Slovak titles as titles", () => {
    for (const title of [
      "CSc.",
      "DrSc.",
      "MVDr.",
      "PharmDr.",
      "PaedDr.",
      "MgA.",
      "BcA.",
      "DiS.",
      "ThDr.",
      "JUDr.",
      "PhDr.",
      "RNDr.",
      "MUDr.",
      "Mgr.",
      "Ing.",
      "Arch.",
      "Doc.",
      "Prof.",
    ]) {
      assert.deepEqual(repairDirectoryName({ firstName: title, lastName: "Jan Novak" }), expected);
    }
  });

  it("reads several titles in the given slot", () => {
    assert.deepEqual(
      repairDirectoryName({ firstName: "Ing. Arch. CSc.", lastName: "Jan Novak" }),
      expected,
    );
  });

  it("treats Ph. D. written with a space as one title", () => {
    for (const title of ["Ph. D.", "Ph.D.", "Ph D", "PhD", "ph. d"]) {
      assert.deepEqual(repairDirectoryName({ firstName: title, lastName: "Jan Novak" }), expected);
    }
    assert.deepEqual(
      repairDirectoryName({ firstName: "Mgr. Ph. D.", lastName: "Jan Novak" }),
      expected,
    );
  });

  it("does not treat a bare Ph or D as a title", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "Ph", lastName: "Jan Novak" }), {
      firstName: "Ph",
      lastName: "Jan Novak",
      middleName: null,
    });
    assert.deepEqual(repairDirectoryName({ firstName: "D.", lastName: "Jan Novak" }), {
      firstName: "D.",
      lastName: "Jan Novak",
      middleName: null,
    });
  });
});

describe("stripNameTitles", () => {
  it("strips Czech and Slovak titles at both ends", () => {
    assert.equal(stripNameTitles("Ing. Arch. Jan Novak, CSc."), "Jan Novak");
    assert.equal(stripNameTitles("MVDr. Jan Novak"), "Jan Novak");
    assert.equal(stripNameTitles("PharmDr. Jan Novak, DrSc."), "Jan Novak");
  });

  it("strips Ph. D. written with a space", () => {
    assert.equal(stripNameTitles("Jan Novak, Ph. D."), "Jan Novak");
    assert.equal(stripNameTitles("Jan Novak Ph.D."), "Jan Novak");
    assert.equal(stripNameTitles("Jan Novak Ph D"), "Jan Novak");
  });

  it("keeps a name that merely contains the letters ph or d", () => {
    assert.equal(stripNameTitles("Phil Dunn"), "Phil Dunn");
    assert.equal(stripNameTitles("Ph Dunn"), "Ph Dunn");
    assert.equal(stripNameTitles("Jan D."), "Jan D.");
  });

  it("still strips the titles the list had before", () => {
    assert.equal(stripNameTitles("Dr. Ada Lovelace, MBA"), "Ada Lovelace");
    assert.equal(stripNameTitles("Prof. Ada Lovelace PhD"), "Ada Lovelace");
    assert.equal(stripNameTitles("Ada Lovelace, MSc."), "Ada Lovelace");
  });
});

describe("repairDirectoryName with input it must not change", () => {
  it("leaves a normal name unchanged", () => {
    assert.deepEqual(
      repairDirectoryName({
        displayName: "Jan Novak",
        firstName: "Jan",
        lastName: "Novak",
        middleName: "Petr",
      }),
      { firstName: "Jan", lastName: "Novak", middleName: "Petr" },
    );
  });

  it("leaves a name with only a first name unchanged", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "Jan", lastName: "" }), {
      firstName: "Jan",
      lastName: "",
      middleName: null,
    });
    assert.deepEqual(repairDirectoryName({ firstName: "MSc", lastName: "" }), {
      firstName: "MSc",
      lastName: "",
      middleName: null,
    });
  });

  it("leaves a family-only name unchanged", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "", lastName: "Avery Schmidt" }), {
      firstName: "",
      lastName: "Avery Schmidt",
      middleName: null,
    });
  });

  it("leaves a real given name that only looks like a title word unchanged", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "Jan", lastName: "Dr. Novak" }), {
      firstName: "Jan",
      lastName: "Dr. Novak",
      middleName: null,
    });
  });

  it("returns empty names for empty input", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "", lastName: "" }), {
      firstName: "",
      lastName: "",
      middleName: null,
    });
  });

  it("leaves the input unchanged when the family slot holds only titles", () => {
    assert.deepEqual(repairDirectoryName({ firstName: "MSc", lastName: "Ph.D." }), {
      firstName: "MSc",
      lastName: "Ph.D.",
      middleName: null,
    });
  });
});

describe("stripNameParentheticals", () => {
  it("removes the brackets of each closed pair and keeps an open one", () => {
    assert.equal(stripNameParentheticals("Middle (Last)"), "Middle Last");
    assert.equal(stripNameParentheticals("(a()"), "a(");
    assert.equal(stripNameParentheticals("a) (b"), "a) (b");
    assert.equal(stripNameParentheticals("() Ada"), "Ada");
  });
});

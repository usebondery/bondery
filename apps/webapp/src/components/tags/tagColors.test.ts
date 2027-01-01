import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPresetColor, parseColorCode, pickTagColor, TAG_COLORS } from "./tagColors";

describe("parseColorCode", () => {
  const sameColor = [
    "#8a6d3b",
    "8A6D3B",
    "  #8a6d3b ",
    "#8a6d3bff",
    "rgb(138, 109, 59)",
    "rgb(138,109,59)",
    "rgb(138 109 59)",
    "RGB( 138 109 59 )",
    "rgba(138, 109, 59, 0.5)",
    "rgb(138 109 59 / 50%)",
  ];
  for (const code of sameColor) {
    it(`reads ${code}`, () => {
      assert.equal(parseColorCode(code), "#8a6d3b");
    });
  }

  it("reads short codes", () => {
    assert.equal(parseColorCode("#f80"), "#ff8800");
    assert.equal(parseColorCode("f808"), "#ff8800");
  });

  it("reads HSL with commas, spaces, degrees and a negative hue", () => {
    assert.equal(parseColorCode("hsl(0, 100%, 50%)"), "#ff0000");
    assert.equal(parseColorCode("hsl(120deg 100% 50%)"), "#00ff00");
    assert.equal(parseColorCode("hsla(-120, 100%, 50%, 1)"), "#0000ff");
    assert.equal(parseColorCode("hsl(0 0% 50%)"), "#808080");
  });

  it("reads RGB in percent", () => {
    assert.equal(parseColorCode("rgb(100% 0% 0%)"), "#ff0000");
  });

  const wrong = [
    "",
    "#8a6d3",
    "rgb(138, 109",
    "rgb(138, 109)",
    "rgb(138, 109, 590)",
    "rgb(1, 2, 3, 4, 5)",
    "rgb(1, 2, 3, x)",
    "rgb(1,,2)",
    "hsl(10, 400%, 20%)",
    "hsl(x, 40%, 20%)",
    "brown",
  ];
  for (const code of wrong) {
    it(`rejects "${code}"`, () => {
      assert.equal(parseColorCode(code), null);
    });
  }
});

describe("pickTagColor", () => {
  const [first, second, third] = TAG_COLORS.map(({ value }) => value);

  it("takes the first color that no tag has", () => {
    assert.equal(pickTagColor([]), first);
    assert.equal(pickTagColor([first?.toUpperCase() ?? null, third ?? null]), second);
  });

  it("takes the least used color when all are in use", () => {
    const all = TAG_COLORS.map(({ value }) => value);
    assert.equal(pickTagColor([...all, first ?? null]), second);
  });

  it("ignores custom colors and tags without a color", () => {
    assert.equal(pickTagColor([null, "#8a6d3b"]), first);
  });
});

describe("isPresetColor", () => {
  it("compares without letter case", () => {
    assert.equal(isPresetColor("#FA5252"), true);
    assert.equal(isPresetColor("#8a6d3b"), false);
  });
});

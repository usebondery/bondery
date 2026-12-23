import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import sharp from "sharp";
import { toBimiSvg } from "./bimi-svg.js";

const MAX_BYTES = 32 * 1024;
const OPAQUE = 255;
const ALLOWED_ELEMENTS = new Set([
  "defs",
  "linearGradient",
  "path",
  "rect",
  "stop",
  "svg",
  "title",
]);

const ROOT_TAG = /<svg [^>]*>/u;
const VERSION = / version="1\.2"/u;
const BASE_PROFILE = / baseProfile="tiny-ps"/u;
const SVG_NAMESPACE = / xmlns="http:\/\/www\.w3\.org\/2000\/svg"/u;
const ROOT_POSITION = / [xy]="/u;
const TITLE_FIRST = /^<svg [^>]*>\s*<title>Bondery<\/title>/u;
const TITLE_TAG = /<title>/gu;
const ELEMENT_NAME = /<(?<name>[a-zA-Z]+)/gu;
const FORBIDDEN_ATTRIBUTE = / (?:style|class|on[a-z]+|(?:xlink:)?href)=/u;
const EXTERNAL_URL = /url\((?!#)/u;
const GRADIENT_FILL = /url\(#[^)]+\)/u;
const NO_BACKGROUND_ERROR = /found 0/u;
const NOT_SQUARE_ERROR = /must be square/u;

const icon = readFileSync(new URL("../src/assets/icon.svg", import.meta.url), "utf8");
const bimi = toBimiSvg(icon);
const rootTag = ROOT_TAG.exec(bimi)?.[0] ?? "";

describe("toBimiSvg", () => {
  it("declares the SVG Tiny PS profile on the root", () => {
    assert.match(rootTag, VERSION);
    assert.match(rootTag, BASE_PROFILE);
    assert.match(rootTag, SVG_NAMESPACE);
    assert.doesNotMatch(rootTag, ROOT_POSITION);
  });

  it("puts the company name in one title, first in the document", () => {
    assert.match(bimi, TITLE_FIRST);
    assert.equal(bimi.match(TITLE_TAG)?.length, 1);
  });

  it("holds only elements the profile allows, with no style, script or external reference", () => {
    const elements = [...bimi.matchAll(ELEMENT_NAME)].map((m) => m.groups?.["name"]);
    assert.deepEqual(
      elements.filter((name) => !ALLOWED_ELEMENTS.has(name ?? "")),
      [],
    );
    assert.doesNotMatch(bimi, FORBIDDEN_ATTRIBUTE);
    assert.doesNotMatch(bimi, EXTERNAL_URL);
  });

  it("stays under the 32 KB limit", () => {
    assert.ok(Buffer.byteLength(bimi) <= MAX_BYTES);
  });

  it("fills the whole square, so no corner is transparent", async () => {
    const { channels } = await sharp(Buffer.from(bimi)).ensureAlpha().stats();
    assert.equal(channels[3]?.min, OPAQUE);
  });

  it("rejects an icon whose background it cannot find", () => {
    assert.throws(() => toBimiSvg(icon.replace(GRADIENT_FILL, "red")), NO_BACKGROUND_ERROR);
  });

  it("rejects an icon that is not square", () => {
    assert.throws(() => toBimiSvg(icon.replace("0 0 512 512", "0 0 512 256")), NOT_SQUARE_ERROR);
  });
});

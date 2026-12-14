import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readWebpSize } from "./webp-size.mjs";

const HEADER_BYTES = 40;
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const FOURTEEN_BIT_RANGE = 2 ** 14;
const UINT24_RANGE = 2 ** 24;
const UINT24_BYTES = 3;

/**
 * A RIFF/WEBP header for `chunk`, padded to a plausible length. Only the bytes the reader looks
 * at are meaningful. The caller writes the chunk fields into the returned buffer.
 *
 * @param {string} chunk Four-character chunk tag.
 * @returns {Buffer}
 */
function header(chunk) {
  const buffer = Buffer.alloc(HEADER_BYTES);
  buffer.write("RIFF", 0, "latin1");
  buffer.write("WEBP", 8, "latin1");
  buffer.write(chunk, 12, "latin1");
  return buffer;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} scale Two upscaling bits that share a word with each VP8 dimension (0 to 3).
 */
function lossy(width, height, scale = 0) {
  const buffer = header("VP8 ");
  buffer.set([0x9d, 0x01, 0x2a], 23);
  buffer.writeUInt16LE(width + scale * FOURTEEN_BIT_RANGE, 26);
  buffer.writeUInt16LE(height + scale * FOURTEEN_BIT_RANGE, 28);
  return buffer;
}

/**
 * @param {number} width
 * @param {number} height
 */
function lossless(width, height) {
  const buffer = header("VP8L");
  buffer[20] = 0x2f;
  buffer.writeUInt32LE(width - 1 + (height - 1) * FOURTEEN_BIT_RANGE, 21);
  return buffer;
}

/**
 * @param {number} width
 * @param {number} height
 */
function extended(width, height) {
  const buffer = header("VP8X");
  buffer.writeUIntLE(width - 1, 24, UINT24_BYTES);
  buffer.writeUIntLE(height - 1, 27, UINT24_BYTES);
  return buffer;
}

describe("readWebpSize", () => {
  it("reads a lossy VP8 header", () => {
    assert.deepEqual(readWebpSize(lossy(OG_WIDTH, OG_HEIGHT)), {
      encoding: "VP8 ",
      height: OG_HEIGHT,
      width: OG_WIDTH,
    });
  });

  it("ignores the two scale bits of a VP8 dimension", () => {
    assert.deepEqual(readWebpSize(lossy(OG_WIDTH, OG_HEIGHT, 3)), {
      encoding: "VP8 ",
      height: OG_HEIGHT,
      width: OG_WIDTH,
    });
  });

  it("reads a lossless VP8L header", () => {
    assert.deepEqual(readWebpSize(lossless(OG_WIDTH, OG_HEIGHT)), {
      encoding: "VP8L",
      height: OG_HEIGHT,
      width: OG_WIDTH,
    });
  });

  it("reads the largest VP8L size, which uses every bit of each axis", () => {
    assert.deepEqual(readWebpSize(lossless(FOURTEEN_BIT_RANGE, FOURTEEN_BIT_RANGE)), {
      encoding: "VP8L",
      height: FOURTEEN_BIT_RANGE,
      width: FOURTEEN_BIT_RANGE,
    });
  });

  it("reads an extended VP8X canvas", () => {
    assert.deepEqual(readWebpSize(extended(OG_WIDTH, OG_HEIGHT)), {
      encoding: "VP8X",
      height: OG_HEIGHT,
      width: OG_WIDTH,
    });
  });

  it("reads a VP8X canvas wider than 16 bits", () => {
    assert.deepEqual(readWebpSize(extended(UINT24_RANGE, 1)), {
      encoding: "VP8X",
      height: 1,
      width: UINT24_RANGE,
    });
  });

  it("reads a view into a larger buffer, as fetch can return", () => {
    const padded = Buffer.concat([Buffer.alloc(7), lossless(OG_WIDTH, OG_HEIGHT)]);
    assert.deepEqual(readWebpSize(padded.subarray(7)), {
      encoding: "VP8L",
      height: OG_HEIGHT,
      width: OG_WIDTH,
    });
  });

  it("returns null for a PNG, a truncated file and an empty body", () => {
    const png = Buffer.alloc(HEADER_BYTES);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.equal(readWebpSize(png), null);
    assert.equal(readWebpSize(lossy(OG_WIDTH, OG_HEIGHT).subarray(0, 20)), null);
    assert.equal(readWebpSize(new Uint8Array()), null);
  });

  it("returns null for a RIFF file that is not WebP", () => {
    const wave = lossy(OG_WIDTH, OG_HEIGHT);
    wave.write("WAVE", 8, "latin1");
    assert.equal(readWebpSize(wave), null);
  });

  it("returns null for a VP8 chunk with no start code and a VP8L chunk with no signature", () => {
    const noStartCode = lossy(OG_WIDTH, OG_HEIGHT);
    noStartCode[23] = 0;
    assert.equal(readWebpSize(noStartCode), null);

    const noSignature = lossless(OG_WIDTH, OG_HEIGHT);
    noSignature[20] = 0;
    assert.equal(readWebpSize(noSignature), null);
  });

  it("returns null for an unknown first chunk", () => {
    assert.equal(readWebpSize(header("ANIM")), null);
  });
});

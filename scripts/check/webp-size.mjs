/**
 * Read the pixel size of a WebP file from its header, with no image library.
 *
 * A WebP file is a RIFF container. The first chunk after the `WEBP` tag says which of three
 * encodings the file uses, and each stores its size differently:
 *
 * - `VP8 ` (lossy): a 14-bit width and height in the key-frame header, after the 3-byte frame tag
 *   and the start code `9d 01 2a`. The top two bits of each 16-bit word are a scale hint.
 * - `VP8L` (lossless): a 14-bit width and a 14-bit height, each stored minus one, packed in one
 *   32-bit little-endian word after the `2f` signature.
 * - `VP8X` (extended): the canvas width and height, each stored minus one in 24 bits.
 *
 * The reader uses `Buffer` methods and arithmetic. A 14-bit field is a remainder by 2^14.
 *
 * Reference: https://developers.google.com/speed/webp/docs/riff_container
 */

const RIFF_TAG = "RIFF";
const WEBP_TAG = "WEBP";
/** Bytes the longest read needs: the `VP8X` canvas height ends at byte 30. */
const MIN_HEADER_BYTES = 30;
const WEBP_TAG_OFFSET = 8;
const CHUNK_TAG_OFFSET = 12;
const VP8_START_CODE_OFFSET = 23;
const VP8_START_CODE = [0x9d, 0x01, 0x2a];
const VP8L_SIGNATURE_OFFSET = 20;
const VP8L_SIGNATURE = 0x2f;
/** A VP8 and VP8L dimension uses 14 bits. */
const FOURTEEN_BIT_RANGE = 2 ** 14;
const UINT24_BYTES = 3;

/**
 * @typedef {object} WebpSize
 * @property {number} width
 * @property {number} height
 * @property {"VP8 " | "VP8L" | "VP8X"} encoding Which header the size came from.
 */

/**
 * @param {Buffer} buffer
 * @param {number} offset
 * @param {string} tag
 * @returns {boolean}
 */
function hasTag(buffer, offset, tag) {
  return buffer.toString("latin1", offset, offset + tag.length) === tag;
}

/**
 * @param {Buffer} buffer
 * @returns {WebpSize | null}
 */
function readLossy(buffer) {
  const hasStartCode = VP8_START_CODE.every(
    (value, index) => buffer[VP8_START_CODE_OFFSET + index] === value,
  );
  if (!hasStartCode) {
    return null;
  }
  return {
    encoding: "VP8 ",
    height: buffer.readUInt16LE(28) % FOURTEEN_BIT_RANGE,
    width: buffer.readUInt16LE(26) % FOURTEEN_BIT_RANGE,
  };
}

/**
 * @param {Buffer} buffer
 * @returns {WebpSize | null}
 */
function readLossless(buffer) {
  if (buffer[VP8L_SIGNATURE_OFFSET] !== VP8L_SIGNATURE) {
    return null;
  }
  const packed = buffer.readUInt32LE(21);
  return {
    encoding: "VP8L",
    height: (Math.floor(packed / FOURTEEN_BIT_RANGE) % FOURTEEN_BIT_RANGE) + 1,
    width: (packed % FOURTEEN_BIT_RANGE) + 1,
  };
}

/**
 * The pixel size of a WebP file, or null when the bytes are not a WebP file this reader knows.
 *
 * @param {Uint8Array} bytes
 * @returns {WebpSize | null}
 */
function readWebpSize(bytes) {
  if (bytes.length < MIN_HEADER_BYTES) {
    return null;
  }
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (!(hasTag(buffer, 0, RIFF_TAG) && hasTag(buffer, WEBP_TAG_OFFSET, WEBP_TAG))) {
    return null;
  }

  if (hasTag(buffer, CHUNK_TAG_OFFSET, "VP8 ")) {
    return readLossy(buffer);
  }
  if (hasTag(buffer, CHUNK_TAG_OFFSET, "VP8L")) {
    return readLossless(buffer);
  }
  if (hasTag(buffer, CHUNK_TAG_OFFSET, "VP8X")) {
    return {
      encoding: "VP8X",
      height: buffer.readUIntLE(27, UINT24_BYTES) + 1,
      width: buffer.readUIntLE(24, UINT24_BYTES) + 1,
    };
  }
  return null;
}

export { readWebpSize };

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dropzoneRejectionReason } from "./dropzone-rejection.js";

/** A refusal in the shape react-dropzone reports it. */
function rejection(...codes: string[]) {
  return { errors: codes.map((code) => ({ code, message: code })) };
}

describe("dropzoneRejectionReason", () => {
  it("names a file of the wrong type", () => {
    assert.equal(dropzoneRejectionReason([rejection("file-invalid-type")]), "invalid-file-type");
  });

  it("names a file over the size limit", () => {
    assert.equal(dropzoneRejectionReason([rejection("file-too-large")]), "file-too-large");
  });

  it("names a drop of more than one file", () => {
    const drop = [rejection("too-many-files"), rejection("too-many-files")];

    assert.equal(dropzoneRejectionReason(drop), "too-many-files");
  });

  it("puts too many files before the problem of one of the files", () => {
    const drop = [rejection("file-too-large", "too-many-files"), rejection("too-many-files")];

    assert.equal(dropzoneRejectionReason(drop), "too-many-files");
  });

  it("puts a file that is too large before a file of the wrong type", () => {
    const drop = [rejection("file-invalid-type"), rejection("file-too-large")];

    assert.equal(dropzoneRejectionReason(drop), "file-too-large");
  });

  it("falls back to the wrong-type message for a code it does not know", () => {
    assert.equal(dropzoneRejectionReason([rejection("file-too-small")]), "invalid-file-type");
    assert.equal(dropzoneRejectionReason([]), "invalid-file-type");
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DavXmlError } from "./errors.js";
import { CARDDAV_NS, DAV_NS } from "./names.js";
import { parseProppatch } from "./parse-proppatch.js";

describe("parseProppatch", () => {
  it("lists the properties of set and remove in document order", () => {
    const body = `<?xml version="1.0"?>
<A:propertyupdate xmlns:A="DAV:" xmlns:B="urn:ietf:params:xml:ns:carddav">
  <A:set><A:prop><A:displayname>Mine</A:displayname></A:prop></A:set>
  <A:remove><A:prop><B:addressbook-description/></A:prop></A:remove>
</A:propertyupdate>`;
    assert.deepEqual(parseProppatch(body), [
      { name: "displayname", ns: DAV_NS },
      { name: "addressbook-description", ns: CARDDAV_NS },
    ]);
  });

  it("rejects a document that is not a propertyupdate", () => {
    assert.throws(
      () => parseProppatch(`<D:propfind xmlns:D="DAV:"><D:allprop/></D:propfind>`),
      (error) => error instanceof DavXmlError && error.code === "invalid_request",
    );
  });

  it("rejects a propertyupdate without a property", () => {
    assert.throws(
      () =>
        parseProppatch(
          `<D:propertyupdate xmlns:D="DAV:"><D:set><D:prop/></D:set></D:propertyupdate>`,
        ),
      (error) => error instanceof DavXmlError && error.code === "invalid_request",
    );
  });

  it("rejects a DOCTYPE", () => {
    assert.throws(
      () => parseProppatch(`<!DOCTYPE x [<!ENTITY a "b">]><D:propertyupdate xmlns:D="DAV:"/>`),
      (error) => error instanceof DavXmlError && error.code === "forbidden_construct",
    );
  });
});

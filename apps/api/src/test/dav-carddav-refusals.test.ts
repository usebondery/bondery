import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import {
  addressbookQuery,
  IOS_CARD_LISTING,
  iosMultiget,
  SYNC_INITIAL,
} from "../lib/dav/xml/fixtures.js";
import { useDavHarness, XML } from "./dav-route-harness.js";
import * as xml from "./dav-xml-assertions.js";

const VCARD_START_PATTERN = /BEGIN:VCARD/;

const FINITE_DEPTH_PATTERN = /propfind-finite-depth/;
const NEED_PRIVILEGES_PATTERN = /need-privileges/;
const SUPPORTED_REPORT_PATTERN = /supported-report/;
const PROPFIND_PATTERN = /PROPFIND/;
const REPORT_PATTERN = /REPORT/;
const WITHIN_LIMITS_PATTERN = /number-of-matches-within-limits/;

const byText = (left: string, right: string) => left.localeCompare(right);

describe("the CardDAV read routes: refusals and limits", () => {
  const dav = useDavHarness();

  describe("tenant isolation", () => {
    it("answers 404 for another user's principal, home, address book and cards", async () => {
      const owner = await dav.setup(["Ada"]);
      const intruder = await dav.setup(["Mallory"]);
      const personId = owner.personIds[0] as string;
      const ownerPaths = [
        `/dav/principals/${owner.device.userId}/`,
        `/dav/addressbooks/${owner.device.userId}/`,
        dav.bookUrl(owner.device),
        dav.cardUrl(owner.device, personId),
      ];

      for (const url of ownerPaths) {
        for (const method of ["PROPFIND", "GET", "REPORT", "PUT", "DELETE", "PROPPATCH"]) {
          const response = await dav.send(intruder.device, method, {
            headers: XML,
            payload: iosMultiget([url]),
            url,
          });
          assert.equal(response.statusCode, 404, `${method} ${url}`);
          assert.equal(response.body, "");
        }
      }
    });

    it("answers 404 for unknown paths", async () => {
      const { device } = await dav.setup(["Ada"]);
      for (const url of [
        "/dav/nothing",
        "/dav/principals/",
        `/dav/principals/${device.userId}/extra/`,
        `/dav/addressbooks/${device.userId}/other/`,
        `${dav.bookUrl(device)}note.txt`,
        `${dav.bookUrl(device)}x.vcf/`,
      ]) {
        const response = await dav.send(device, "GET", { url });
        assert.equal(response.statusCode, 404, url);
      }
    });

    it("keeps another user's cards out of a multiget", async () => {
      const owner = await dav.setup(["Ada"]);
      const intruder = await dav.setup(["Mallory"]);
      const foreign = dav.cardUrl(owner.device, owner.personIds[0] as string);
      const response = await dav.send(intruder.device, "REPORT", {
        headers: XML,
        payload: iosMultiget([foreign]),
        url: dav.bookUrl(intruder.device),
      });
      const [answer] = xml.readMultistatus(response.body);
      assert.equal(answer?.status, 404);
      assert.equal(answer?.href, foreign);
    });
  });

  describe("refusals", () => {
    it("answers 403 with propfind-finite-depth for Depth infinity", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "infinity" },
        payload: IOS_CARD_LISTING,
        url: dav.bookUrl(device),
      });
      assert.equal(response.statusCode, 403);
      assert.match(response.body, FINITE_DEPTH_PATTERN);

      const invalid = await dav.send(device, "PROPFIND", {
        headers: { depth: "2" },
        url: dav.bookUrl(device),
      });
      assert.equal(invalid.statusCode, 400);
    });

    it("answers 403 with need-privileges for PUT and DELETE", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      for (const method of ["PUT", "DELETE"]) {
        const response = await dav.send(device, method, {
          headers: { "content-type": "text/vcard" },
          payload: "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:X\r\nEND:VCARD\r\n",
          url: dav.cardUrl(device, personIds[0] as string),
        });
        assert.equal(response.statusCode, 403, method);
        assert.match(response.body, NEED_PRIVILEGES_PATTERN);
      }
    });

    it("answers PROPPATCH with a 207 that holds a 403 for each property", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await dav.send(device, "PROPPATCH", {
        headers: XML,
        payload: `<D:propertyupdate xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:carddav">
          <D:set><D:prop><D:displayname>Mine</D:displayname></D:prop></D:set>
          <D:remove><D:prop><C:addressbook-description/></D:prop></D:remove>
        </D:propertyupdate>`,
        url: dav.bookUrl(device),
      });
      assert.equal(response.statusCode, 207);
      const [entry] = xml.readMultistatus(response.body);
      assert.deepEqual(
        entry?.propstats.map((p) => p.status),
        [403],
      );
      assert.deepEqual(Object.keys(entry?.propstats[0]?.props ?? {}), [
        "displayname",
        "addressbook-description",
      ]);
    });

    it("answers 403 with supported-report for sync-collection and other reports", async () => {
      const { device } = await dav.setup(["Ada"]);
      for (const payload of [
        SYNC_INITIAL,
        '<D:version-tree xmlns:D="DAV:"><D:prop/></D:version-tree>',
      ]) {
        const response = await dav.send(device, "REPORT", {
          headers: XML,
          payload,
          url: dav.bookUrl(device),
        });
        assert.equal(response.statusCode, 403);
        assert.match(response.body, SUPPORTED_REPORT_PATTERN);
      }
      const onRoot = await dav.send(device, "REPORT", {
        headers: XML,
        payload: SYNC_INITIAL,
        url: "/dav/",
      });
      assert.equal(onRoot.statusCode, 403);
    });

    it("answers 405 with Allow for the methods the address book does not serve", async () => {
      const { device } = await dav.setup(["Ada"]);
      for (const method of [
        "MKCOL",
        "COPY",
        "MOVE",
        "LOCK",
        "UNLOCK",
        "MKCALENDAR",
        "ACL",
        "POST",
        "PATCH",
      ]) {
        const response = await dav.send(device, method, { url: dav.bookUrl(device) });
        assert.equal(response.statusCode, 405, method);
        assert.match(String(response.headers["allow"]), PROPFIND_PATTERN);
      }
      const collectionGet = await dav.send(device, "GET", { url: dav.bookUrl(device) });
      assert.equal(collectionGet.statusCode, 405);
      assert.match(String(collectionGet.headers["allow"]), REPORT_PATTERN);
    });

    it("answers 400 for a DOCTYPE, malformed XML and a bad report", async () => {
      const { device } = await dav.setup(["Ada"]);
      for (const payload of [
        '<!DOCTYPE x [<!ENTITY a "b">]><propfind xmlns="DAV:"><allprop/></propfind>',
        "<propfind",
        '<D:other xmlns:D="DAV:"/>',
      ]) {
        const response = await dav.send(device, "PROPFIND", {
          headers: XML,
          payload,
          url: dav.bookUrl(device),
        });
        assert.equal(response.statusCode, 400, payload);
      }
      const report = await dav.send(device, "REPORT", {
        headers: XML,
        payload: "",
        url: dav.bookUrl(device),
      });
      assert.equal(report.statusCode, 400);
    });

    it("answers 413 for a body over the cap", async () => {
      const { device } = await dav.setup(["Ada"]);
      const padding = "a".repeat(1024 * 1024 + 1);
      const xmlBody = await dav.send(device, "PROPFIND", {
        headers: XML,
        payload: `<propfind xmlns="DAV:"><allprop/><!--${padding}--></propfind>`,
        url: dav.bookUrl(device),
      });
      assert.equal(xmlBody.statusCode, 413);

      const vcard = await dav.send(device, "PUT", {
        headers: { "content-type": "text/vcard" },
        payload: "a".repeat(CARDDAV_LIMITS.vcardBodyMaxBytes + 1),
        url: `${dav.bookUrl(device)}x.vcf`,
      });
      assert.equal(vcard.statusCode, 413);
    });
  });

  describe("multiget and query", () => {
    it("answers 403 above the href cap", async () => {
      const { device } = await dav.setup(["Ada"]);
      const hrefs = Array.from(
        { length: CARDDAV_LIMITS.multigetMaxHrefs + 1 },
        (_, index) => `${dav.bookUrl(device)}c${index}.vcf`,
      );
      const response = await dav.send(device, "REPORT", {
        headers: XML,
        payload: iosMultiget(hrefs),
        url: dav.bookUrl(device),
      });
      assert.equal(response.statusCode, 403);
      assert.match(response.body, WITHIN_LIMITS_PATTERN);
    });

    it("answers 404 per href for unknown and foreign hrefs, and decodes percent-encoding", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      const [personId] = personIds as [string];
      const encoded = `${dav.bookUrl(device)}${personId.replace("-", "%2D")}.vcf`;
      const absolute = `https://dav.example.test${dav.cardUrl(device, personId)}`;
      const unknown = `${dav.bookUrl(device)}00000000-0000-4000-8000-000000000000.vcf`;
      const foreign = "/dav/addressbooks/someone-else/bondery/a.vcf";
      const elsewhere = "/somewhere/else.vcf";

      const response = await dav.send(device, "REPORT", {
        headers: XML,
        payload: iosMultiget([encoded, absolute, unknown, foreign, elsewhere]),
        url: dav.bookUrl(device),
      });
      assert.equal(response.statusCode, 207);
      const answers = xml.readMultistatus(response.body);
      const ok = answers.filter((answer) => answer.status === null);
      assert.equal(ok.length, 1, "the encoded and the absolute href name one card");
      assert.equal(ok[0]?.href, dav.cardUrl(device, personId));
      const missing = answers.filter((answer) => answer.status === 404).map((a) => a.href);
      assert.deepEqual(missing.sort(byText), [foreign, elsewhere, unknown].sort(byText));
    });

    it("answers addressbook-query with every card and honors the limit", async () => {
      const { device } = await dav.setup(["Ada", "Grace", "Linus"]);
      const all = await dav.send(device, "REPORT", {
        headers: XML,
        payload: addressbookQuery(100),
        url: dav.bookUrl(device),
      });
      assert.equal(xml.readMultistatus(all.body).length, 3);
      const [first] = xml.readMultistatus(all.body);
      assert.match(xml.propsWithStatus(first, 200)["address-data"].text, VCARD_START_PATTERN);

      const limited = await dav.send(device, "REPORT", {
        headers: XML,
        payload: addressbookQuery(2),
        url: dav.bookUrl(device),
      });
      assert.equal(xml.readMultistatus(limited.body).length, 2);
    });
  });

  describe("response cap", () => {
    it("answers 507 instead of a body over the cap", async () => {
      const { device, personIds } = await dav.setup(["Ada", "Grace"]);
      const limits = CARDDAV_LIMITS as { multistatusMaxBytes: number };
      const original = limits.multistatusMaxBytes;
      limits.multistatusMaxBytes = 200;
      try {
        const listing = await dav.send(device, "PROPFIND", {
          headers: { ...XML, depth: "1" },
          payload: IOS_CARD_LISTING,
          url: dav.bookUrl(device),
        });
        assert.equal(listing.statusCode, 507);
        assert.equal(listing.body, "");

        const multiget = await dav.send(device, "REPORT", {
          headers: XML,
          payload: iosMultiget(personIds.map((id) => dav.cardUrl(device, id))),
          url: dav.bookUrl(device),
        });
        assert.equal(multiget.statusCode, 507);
      } finally {
        limits.multistatusMaxBytes = original;
      }
    });
  });
});

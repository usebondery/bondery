import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { deleteContact } from "../domains/contacts/delete-contact.js";
import { updateContact } from "../domains/contacts/update-contact.js";
import { renderCard } from "../lib/carddav/render-card.js";
import {
  DAVX5_ADDRESS_BOOK,
  davx5Multiget,
  IOS_CARD_LISTING,
  IOS_HOME_SET,
  iosMultiget,
  MACOS_PRINCIPAL,
  THUNDERBIRD_HOME_SET,
  thunderbirdMultiget,
} from "../lib/dav/xml/fixtures.js";
import { useDavHarness, XML } from "./dav-route-harness.js";
import * as xml from "./dav-xml-assertions.js";

const TRAILING_SLASHES_PATTERN = /\/+$/u;
const VCARD_START_PATTERN = /BEGIN:VCARD/u;
const FN_ADA_PATTERN = /FN:Ada /u;
const IOS_AGENT = "iOS/17.4 (21E219) dataaccessd/1.0";

const XML_CONTENT_TYPE_PATTERN = /^application\/xml/u;

describe("the CardDAV read routes", () => {
  const dav = useDavHarness();

  describe("discovery as a client walks it", () => {
    it("reaches the address book and downloads a card", async () => {
      const { device, personIds } = await dav.setup(["Ada", "Grace", "Linus"]);
      const [firstId] = personIds as [string];

      const wellKnown = await dav.app.inject({ method: "GET", url: "/.well-known/carddav" });
      assert.equal(wellKnown.statusCode, 301);
      assert.equal(
        wellKnown.headers["location"],
        `${(process.env["BONDERY_PUBLIC_API_URL"] ?? "").replace(TRAILING_SLASHES_PATTERN, "")}/dav/`,
      );

      const root = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "0" },
        payload: MACOS_PRINCIPAL,
        url: "/dav/",
      });
      assert.equal(root.statusCode, 207);
      assert.equal(root.headers["dav"], "1, 3, addressbook");
      assert.match(String(root.headers["content-type"]), XML_CONTENT_TYPE_PATTERN);
      const [rootEntry] = xml.readMultistatus(root.body);
      const rootProps = xml.propsWithStatus(rootEntry, 200);
      assert.equal(rootEntry?.href, "/dav/");
      assert.deepEqual(xml.childNames(rootProps["resourcetype"]), ["collection"]);
      const principal = `/dav/principals/${device.userId}/`;
      assert.equal(rootProps["current-user-principal"].children[0].text, principal);
      assert.equal(rootProps["principal-URL"].children[0].text, principal);

      const principalResponse = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "0" },
        payload: IOS_HOME_SET,
        url: principal,
      });
      const [principalEntry] = xml.readMultistatus(principalResponse.body);
      const principalProps = xml.propsWithStatus(principalEntry, 200);
      const home = `/dav/addressbooks/${device.userId}/`;
      assert.equal(principalProps["addressbook-home-set"].children[0].text, home);

      const homeResponse = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "1" },
        payload: THUNDERBIRD_HOME_SET,
        url: home,
      });
      const homeEntries = xml.readMultistatus(homeResponse.body);
      assert.deepEqual(
        homeEntries.map((entry) => entry.href),
        [home, dav.bookUrl(device)],
      );

      const bookResponse = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "0" },
        payload: DAVX5_ADDRESS_BOOK,
        url: dav.bookUrl(device),
      });
      const [bookEntry] = xml.readMultistatus(bookResponse.body);
      const bookProps = xml.propsWithStatus(bookEntry, 200);
      assert.deepEqual(xml.childNames(bookProps["resourcetype"]), ["collection", "addressbook"]);
      assert.equal(bookProps["displayname"].text, "Bondery");
      const state = await prisma.carddavAddressBook.findUniqueOrThrow({
        where: { userId: device.userId },
      });
      assert.equal(
        bookProps["getctag"].text,
        `https://usebondery.com/ns/sync/${state.generation}-${state.revision}`,
      );
      assert.equal(bookProps["sync-token"].text, bookProps["getctag"].text);
      const reports = bookProps["supported-report-set"].children.map(
        (report) => report.children[0]?.children[0]?.name,
      );
      assert.deepEqual(reports, ["addressbook-multiget", "addressbook-query", "sync-collection"]);
      assert.deepEqual(
        bookProps["supported-address-data"].children.map((type) => [
          type.attributes["content-type"],
          type.attributes["version"],
        ]),
        [["text/vcard", "3.0"]],
      );
      assert.deepEqual(
        bookProps["current-user-privilege-set"].children.map((p) => p.children[0].name),
        [
          "read",
          "write",
          "write-content",
          "write-properties",
          "bind",
          "unbind",
          "read-current-user-privilege-set",
        ],
      );

      const listing = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "1" },
        payload: IOS_CARD_LISTING,
        url: dav.bookUrl(device),
      });
      const entries = xml.readMultistatus(listing.body);
      assert.equal(entries.length, 4);
      const cardEntries = entries.slice(1);
      for (const entry of cardEntries) {
        const props = xml.propsWithStatus(entry, 200);
        assert.equal(props["getcontenttype"].text, "text/vcard; charset=utf-8");
        assert.deepEqual(xml.childNames(props["resourcetype"]), []);
        const stored = await prisma.carddavCard.findFirstOrThrow({
          where: {
            addressBookId: state.id,
            href: decodeURIComponent(entry.href.split("/").pop() ?? ""),
          },
        });
        assert.equal(props["getetag"].text, stored.etag);
      }

      const hrefs = personIds.map((id) => dav.cardUrl(device, id));
      const multiget = await dav.send(device, "REPORT", {
        headers: XML,
        payload: iosMultiget(hrefs),
        url: dav.bookUrl(device),
      });
      assert.equal(multiget.statusCode, 207);
      const answers = xml.readMultistatus(multiget.body);
      assert.equal(answers.length, 3);
      for (const answer of answers) {
        const props = xml.propsWithStatus(answer, 200);
        const personId = answer.href.split("/").pop()?.replace(".vcf", "") ?? "";
        const rendered = await renderCard(await dav.cardRecord(device, personId), "3.0");
        assert.equal(props["address-data"].text, rendered.body);
        assert.equal(props["getetag"].text, rendered.etag);
      }

      const download = await dav.send(device, "GET", { url: dav.cardUrl(device, firstId) });
      const record = await dav.cardRecord(device, firstId);
      const rendered = await renderCard(record, "3.0");
      assert.equal(download.statusCode, 200);
      assert.equal(download.body, rendered.body);
      assert.equal(download.headers["etag"], record.etag);
      assert.equal(download.headers["content-type"], "text/vcard; charset=utf-8");
      assert.equal(download.headers["dav"], "1, 3, addressbook");
    });

    it("answers the DAVx5 and Thunderbird multiget bodies", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      const hrefs = personIds.map((id) => dav.cardUrl(device, id));
      for (const payload of [davx5Multiget(hrefs), thunderbirdMultiget(hrefs)]) {
        const response = await dav.send(device, "REPORT", {
          headers: XML,
          payload,
          url: dav.bookUrl(device),
        });
        assert.equal(response.statusCode, 207);
        const [answer] = xml.readMultistatus(response.body);
        assert.match(xml.propsWithStatus(answer, 200)["address-data"].text, VCARD_START_PATTERN);
      }
    });

    it("accepts a collection path without the trailing slash and answers the canonical href", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "0" },
        payload: IOS_CARD_LISTING,
        url: dav.bookUrl(device).replace(TRAILING_SLASHES_PATTERN, ""),
      });
      assert.equal(response.statusCode, 207);
      assert.equal(xml.readMultistatus(response.body)[0]?.href, dav.bookUrl(device));
    });

    it("treats a missing Depth header as 0 and answers allprop and propname", async () => {
      const { device } = await dav.setup(["Ada"]);
      const bare = await dav.send(device, "PROPFIND", { url: dav.bookUrl(device) });
      assert.equal(bare.statusCode, 207);
      const responses = xml.readMultistatus(bare.body);
      assert.equal(responses.length, 1);
      assert.ok(xml.propsWithStatus(responses[0], 200)["getctag"]);

      const names = await dav.send(device, "PROPFIND", {
        headers: XML,
        payload: '<propfind xmlns="DAV:"><propname/></propfind>',
        url: dav.bookUrl(device),
      });
      const [named] = xml.readMultistatus(names.body);
      assert.equal(xml.propsWithStatus(named, 200)["displayname"].text, "");
    });
  });

  describe("revisions", () => {
    it("changes the ctag after a mapped edit and keeps it after a notes-only edit", async () => {
      const { ctx, device, personIds } = await dav.setup(["Ada"]);
      const [personId] = personIds as [string];
      const before = await dav.ctagOf(device);

      await updateContact(ctx, {
        patch: { keepFrequencyDays: 30, notes: "<p>Private</p>" },
        personId,
      });
      assert.equal(await dav.ctagOf(device), before);

      await updateContact(ctx, { patch: { headline: "Mathematician" }, personId });
      assert.notEqual(await dav.ctagOf(device), before);
    });

    it("answers 304 for a matching If-None-Match", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      const url = dav.cardUrl(device, personIds[0] as string);
      const first = await dav.send(device, "GET", { url });
      const etag = String(first.headers["etag"]);

      for (const value of [etag, `W/${etag}`, `"other", ${etag}`, "*"]) {
        const revalidated = await dav.send(device, "GET", {
          headers: { "if-none-match": value },
          url,
        });
        assert.equal(revalidated.statusCode, 304, value);
        assert.equal(revalidated.body, "");
        assert.equal(revalidated.headers["etag"], etag);
      }
      const stale = await dav.send(device, "GET", {
        headers: { "if-none-match": '"stale-3"' },
        url,
      });
      assert.equal(stale.statusCode, 200);
    });

    it("drops a control character from a GET of a person card", async () => {
      const { ctx, device, personIds } = await dav.setup(["Ada"]);
      const [personId] = personIds as [string];
      await updateContact(ctx, { patch: { firstName: `Ada${String.fromCharCode(1)}` }, personId });
      const download = await dav.send(device, "GET", { url: dav.cardUrl(device, personId) });
      assert.equal(download.statusCode, 200);
      assert.equal(download.body.includes(String.fromCharCode(1)), false);
      assert.match(download.body, FN_ADA_PATTERN);
    });

    it("answers HEAD with the headers of the card", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      const response = await dav.send(device, "HEAD", {
        url: dav.cardUrl(device, personIds[0] as string),
      });
      assert.equal(response.statusCode, 200);
      assert.ok(response.headers["etag"]);
      assert.equal(response.body, "");
      assert.ok(Number(response.headers["content-length"]) > 0);
    });

    it("answers 404 for a deleted contact and drops it from the Depth 1 listing", async () => {
      const { ctx, device, personIds } = await dav.setup(["Ada", "Grace"]);
      const [gone] = personIds as [string, string];
      await deleteContact(ctx, gone);

      const response = await dav.send(device, "GET", { url: dav.cardUrl(device, gone) });
      assert.equal(response.statusCode, 404);

      const listing = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "1" },
        payload: IOS_CARD_LISTING,
        url: dav.bookUrl(device),
      });
      const hrefs = xml.readMultistatus(listing.body).map((entry) => entry.href);
      assert.equal(hrefs.length, 2);
      assert.equal(hrefs.includes(dav.cardUrl(device, gone)), false);
    });

    it("answers a PROPFIND on one card and 404 for a missing card", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      const url = dav.cardUrl(device, personIds[0] as string);
      const found = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "0" },
        payload: IOS_CARD_LISTING,
        url,
      });
      assert.equal(found.statusCode, 207);
      const [entry] = xml.readMultistatus(found.body);
      assert.equal(entry?.href, url);

      const missing = await dav.send(device, "PROPFIND", {
        headers: XML,
        payload: IOS_CARD_LISTING,
        url: dav.cardUrl(device, "00000000-0000-4000-8000-000000000000"),
      });
      assert.equal(missing.statusCode, 404);
    });
  });

  describe("device bookkeeping", () => {
    async function readDevice(device: Device) {
      return prisma.carddavDevice.findUniqueOrThrow({ where: { id: device.deviceId } });
    }

    it("writes last_seen_at once per minute and sets the client family once", async () => {
      const { device } = await dav.setup(["Ada"]);
      await dav.send(device, "PROPFIND", { headers: { ...XML, depth: "0" }, url: "/dav/" });
      const first = await readDevice(device);
      assert.ok(first.lastSeenAt);
      assert.equal(first.clientFamily, "dataaccessd");
      assert.equal(first.userAgent, IOS_AGENT);

      await dav.send(
        device,
        "PROPFIND",
        { headers: { ...XML, depth: "0" }, url: "/dav/" },
        "DAVx5/4.4",
      );
      const second = await readDevice(device);
      assert.equal(second.lastSeenAt?.getTime(), first.lastSeenAt?.getTime());
      assert.equal(second.clientFamily, "dataaccessd");

      const stale = new Date(Date.now() - 120_000);
      await prisma.carddavDevice.update({
        data: { lastSeenAt: stale },
        where: { id: device.deviceId },
      });
      await dav.send(device, "PROPFIND", { headers: { ...XML, depth: "0" }, url: "/dav/" });
      const third = await readDevice(device);
      assert.ok((third.lastSeenAt?.getTime() ?? 0) > stale.getTime());
      assert.equal(third.clientFamily, "dataaccessd");
    });

    it("writes last_synced_at for a Depth 1 listing and a multiget, once per minute", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      assert.equal((await readDevice(device)).lastSyncedAt, null);

      await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "0" },
        payload: IOS_CARD_LISTING,
        url: dav.bookUrl(device),
      });
      assert.equal((await readDevice(device)).lastSyncedAt, null, "Depth 0 is not a sync");

      await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "1" },
        payload: IOS_CARD_LISTING,
        url: dav.bookUrl(device),
      });
      const first = (await readDevice(device)).lastSyncedAt;
      assert.ok(first);

      await dav.send(device, "REPORT", {
        headers: XML,
        payload: iosMultiget([dav.cardUrl(device, personIds[0] as string)]),
        url: dav.bookUrl(device),
      });
      assert.equal((await readDevice(device)).lastSyncedAt?.getTime(), first?.getTime());

      await prisma.carddavDevice.update({
        data: { lastSyncedAt: new Date(Date.now() - 120_000) },
        where: { id: device.deviceId },
      });
      await dav.send(device, "REPORT", {
        headers: XML,
        payload: iosMultiget([dav.cardUrl(device, personIds[0] as string)]),
        url: dav.bookUrl(device),
      });
      assert.ok(((await readDevice(device)).lastSyncedAt?.getTime() ?? 0) > Date.now() - 60_000);
    });
  });

  describe("authentication stays in front", () => {
    it("answers 401 with the challenge for every method without credentials", async () => {
      const { device } = await dav.setup(["Ada"]);
      for (const method of ["PROPFIND", "REPORT", "GET", "PUT", "MKCALENDAR"]) {
        const response = await dav.app.inject({
          method: method as "GET",
          url: dav.bookUrl(device),
        });
        assert.equal(response.statusCode, 401, method);
        assert.equal(
          response.headers["www-authenticate"],
          'Basic realm="Bondery", charset="UTF-8"',
        );
      }
    });
  });
});

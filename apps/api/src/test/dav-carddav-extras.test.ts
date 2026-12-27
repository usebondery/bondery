import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { prisma } from "@bondery/db";
import logger from "../lib/platform/logger.js";
import { useDavHarness } from "./dav-route-harness.js";
import {
  cardByHref,
  fetchCard,
  IOS_CREATE_UID,
  iosCreateCard,
  personRow,
  put,
  richPerson,
  setLine,
} from "./dav-write-fixtures.js";

const UNREADABLE_PHONE_PATTERN = /^item\d+\.TEL:12\r?$/mu;
const SHORT_CODE_LABEL_PATTERN = /X-ABLABEL:short code/iu;
const NICKNAME_PATTERN = /^NICKNAME:Janka/mu;
const BLOG_URL_PATTERN = /https:\/\/blog\.example\.com/u;
const HOME_URL_PATTERN = /^(?:item\d+\.)?URL[^:\r\n]*:https:\/\/jana\.example\.com\/?\r?$/mu;

function withNickname(card: string, nickname: string): string {
  return setLine(card, "NICKNAME", `NICKNAME:${nickname}`);
}

describe("card extras on a device write", () => {
  const dav = useDavHarness();

  it("keeps a phone number Bondery cannot read as an extra and saves the readable one", async () => {
    const { device } = await dav.setup(["Ada"]);
    const card = iosCreateCard().replace(
      "END:VCARD",
      "item9.TEL:12\r\nitem9.X-ABLabel:short code\r\nEND:VCARD",
    );

    const created = await put(dav, device, `${IOS_CREATE_UID}.vcf`, card, {
      "if-none-match": "*",
    });
    assert.equal(created.statusCode, 201);

    const stored = await cardByHref(device.userId, `${IOS_CREATE_UID}.vcf`);
    const person = await personRow(stored?.personId ?? "");
    assert.deepEqual(
      person?.phones.map((phone) => `${phone.prefix}${phone.value}`),
      ["+420777123456"],
    );

    const served = await fetchCard(dav, device, `${IOS_CREATE_UID}.vcf`);
    assert.match(served.body, UNREADABLE_PHONE_PATTERN);
    assert.match(served.body, SHORT_CODE_LABEL_PATTERN);

    const resent = await put(dav, device, `${IOS_CREATE_UID}.vcf`, served.body, {
      "if-match": served.etag,
    });
    assert.equal(resent.statusCode, 204);
    assert.equal((await fetchCard(dav, device, `${IOS_CREATE_UID}.vcf`)).etag, served.etag);
  });

  it("keeps a second website as an extra", async () => {
    const { device } = await dav.setup(["Ada"]);
    const card = iosCreateCard().replace("END:VCARD", "URL:https://blog.example.com\r\nEND:VCARD");
    const created = await put(dav, device, `${IOS_CREATE_UID}.vcf`, card, {
      "if-none-match": "*",
    });
    assert.equal(created.statusCode, 201);

    const served = await fetchCard(dav, device, `${IOS_CREATE_UID}.vcf`);
    assert.match(served.body, BLOG_URL_PATTERN);
    assert.match(served.body, HOME_URL_PATTERN);
  });

  it("does not erase an extra that another device added when the write names an older ETag", async () => {
    const { device, personId } = await richPerson(dav);
    const href = `${personId}.vcf`;
    const first = await fetchCard(dav, device, href);

    // Device A adds a nickname.
    const nicknamed = await put(dav, device, href, withNickname(first.body, "Janka"), {
      "if-match": first.etag,
    });
    assert.equal(nicknamed.statusCode, 204);

    // Device B still holds the first card. It edits the phone and knows no nickname.
    const edited = setLine(first.body, "TEL", "TEL:+420 700 000 999");
    const response = await put(dav, device, href, edited, { "if-match": first.etag });
    assert.equal(response.statusCode, 204);

    const served = await fetchCard(dav, device, href);
    assert.match(served.body, NICKNAME_PATTERN);
    const person = await personRow(personId);
    assert.equal(person?.phones[0]?.value, "700000999");
  });

  it("lets the device win and logs the group when both sides changed the extras", async () => {
    const { device, personId } = await richPerson(dav);
    const href = `${personId}.vcf`;
    const first = await fetchCard(dav, device, href);
    await put(dav, device, href, withNickname(first.body, "FromA"), { "if-match": first.etag });

    const info = mock.method(logger, "info");
    try {
      const response = await put(dav, device, href, withNickname(first.body, "FromB"), {
        "if-match": first.etag,
      });
      assert.equal(response.statusCode, 204);
      const conflict = info.mock.calls.find((call) => call.arguments[1] === "carddav.conflict");
      assert.ok(conflict, "the conflict is logged");
      assert.deepEqual((conflict.arguments[0] as { groups: string[] }).groups, ["extras"]);
      assert.ok(!JSON.stringify(info.mock.calls).includes("FromB"));
    } finally {
      info.mock.restore();
    }
    const served = await fetchCard(dav, device, href);
    assert.ok(served.body.includes("NICKNAME:FromB"));
  });

  it("lets the device win when the base version holds no extras", async () => {
    const { device, personId } = await richPerson(dav);
    const href = `${personId}.vcf`;
    const first = await fetchCard(dav, device, href);
    await put(dav, device, href, withNickname(first.body, "Janka"), { "if-match": first.etag });
    // A version row from before the column existed.
    await prisma.$executeRaw`
      UPDATE carddav_card_versions SET extras = NULL WHERE etag = ${first.etag}
    `;

    const edited = setLine(first.body, "TEL", "TEL:+420 700 000 998");
    const response = await put(dav, device, href, edited, { "if-match": first.etag });
    assert.equal(response.statusCode, 204);
    assert.ok(!(await fetchCard(dav, device, href)).body.includes("NICKNAME"));
  });
});

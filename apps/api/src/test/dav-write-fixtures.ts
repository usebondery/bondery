/**
 * Shared fixtures for the CardDAV write tests: request bodies in the shape real clients send, and
 * helpers that read a card back the way a device does. Needs the DAV route harness.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "@bondery/db";
import { escapeRegExp } from "@bondery/helpers/text";
import { updateContact } from "../domains/contacts/update-contact.js";
import { reconcileAddressBook } from "../lib/carddav/reconcile.js";
import type { Device, useDavHarness } from "./dav-route-harness.js";

type Harness = ReturnType<typeof useDavHarness>;

const VCARD_HEADERS = { "content-type": "text/vcard; charset=utf-8" } as const;
const DAVX5_AGENT = "DAVx5/4.4.3-ose (dav4jvm; okhttp/4.12.0) Android/14";
const THUNDERBIRD_AGENT = "Thunderbird/128.4.0";

const IOS_CREATE_UID = "5F1E0E12-6A0B-4E52-9D8C-0B3C2A1F7D10";

/** What iOS sends for a new contact: Apple dialect, `item1` label group, CRLF line ends. */
function iosCreateCard(uid = IOS_CREATE_UID): string {
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "PRODID:-//Apple Inc.//iOS 17.4//EN",
    "N:Novak;Jana;;;",
    "FN:Jana Novak",
    "ORG:Acme;",
    "TITLE:Designer",
    "EMAIL;type=INTERNET;type=HOME;type=pref:jana@example.com",
    "TEL;type=CELL;type=VOICE;type=pref:+420 777 123 456",
    "item1.URL;type=pref:https://jana.example.com",
    "item1.X-ABLabel:_$!<HomePage>!$_",
    "NICKNAME:Janka",
    "X-CUSTOM-FIELD:keep me",
    `UID:${uid}`,
    "END:VCARD",
    "",
  ].join("\r\n");
}

/** What Thunderbird sends for a new contact: no `TYPE` on the email, no organization. */
function thunderbirdCreateCard(uid: string): string {
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "PRODID:-//Mozilla.org/NONSGML Mozilla Calendar V1.1//EN",
    `UID:${uid}`,
    "N:Dvorak;Petr;;;",
    "FN:Petr Dvorak",
    "EMAIL;PREF=1:petr@example.com",
    "END:VCARD",
    "",
  ].join("\r\n");
}

/** A group card as iOS writes it. */
function groupCard(uid: string, members: string[] = []): string {
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "PRODID:-//Apple Inc.//iOS 17.4//EN",
    "N:Family;;;;",
    "FN:Family",
    "X-ADDRESSBOOKSERVER-KIND:group",
    ...members.map((member) => `X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:${member}`),
    `UID:${uid}`,
    "END:VCARD",
    "",
  ].join("\r\n");
}

/** Replaces the first line that starts with `name` (or `name;`), or adds it before `END`. */
function setLine(card: string, name: string, line: string): string {
  const pattern = new RegExp(`^${escapeRegExp(name)}[;:][^\\r\\n]*`, "mu");
  return pattern.test(card)
    ? card.replace(pattern, line)
    : card.replace("END:VCARD", `${line}\r\nEND:VCARD`);
}

function dropLine(card: string, name: string): string {
  return card.replace(new RegExp(`^${escapeRegExp(name)}[;:][^\\r\\n]*\\r?\\n`, "mu"), "");
}

/** Creates the first contact with the fields a device edits, and folds it into the card. */
async function richPerson(dav: Harness) {
  const setup = await dav.setup(["Ada"]);
  const personId = setup.personIds[0] as string;
  await updateContact(setup.ctx, {
    patch: {
      emails: [{ id: randomUUID(), preferred: false, type: "home", value: "ada@example.com" }],
      headline: "Engineer @ Analytical",
      phones: [
        { id: randomUUID(), preferred: false, prefix: "+420", type: "home", value: "777123456" },
      ],
    },
    personId,
  });
  await reconcileAddressBook(setup.device.userId);
  return { ...setup, personId };
}

/** `GET` of a card, as a device does it before it edits. */
async function fetchCard(dav: Harness, device: Device, href: string) {
  const response = await dav.send(device, "GET", { url: `${dav.bookUrl(device)}${href}` });
  assert.equal(response.statusCode, 200, `GET ${href}`);
  const etag = response.headers["etag"];
  assert.equal(typeof etag, "string");
  return { body: response.body, etag: etag as string };
}

function put(
  dav: Harness,
  device: Device,
  href: string,
  payload: string,
  headers: Record<string, string> = {},
) {
  return dav.send(device, "PUT", {
    headers: { ...VCARD_HEADERS, ...headers },
    payload,
    url: `${dav.bookUrl(device)}${href}`,
  });
}

async function personRow(personId: string) {
  return prisma.people.findUnique({
    include: { emails: true, phones: { orderBy: { sortOrder: "asc" } }, vcardExtras: true },
    where: { id: personId },
  });
}

async function cardByHref(userId: string, href: string) {
  const book = await prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId } });
  return prisma.carddavCard.findUnique({
    where: { addressBookId_href: { addressBookId: book.id, href } },
  });
}

export {
  cardByHref,
  DAVX5_AGENT,
  dropLine,
  fetchCard,
  groupCard,
  IOS_CREATE_UID,
  iosCreateCard,
  personRow,
  put,
  richPerson,
  setLine,
  THUNDERBIRD_AGENT,
  thunderbirdCreateCard,
  VCARD_HEADERS,
};

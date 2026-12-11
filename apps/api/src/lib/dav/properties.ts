/**
 * The properties each CardDAV resource answers, and how a PROPFIND or REPORT request picks from
 * them. A property the resource does not define answers in a 404 propstat (RFC 4918).
 */

import { CARDDAV_LIMITS } from "@bondery/schemas";
import { homeHref, principalHref } from "./paths.js";
import {
  cardName,
  csName,
  type DavPropstat,
  davName,
  type PropfindRequest,
  type QName,
  sameQName,
  type XmlElement,
  type XmlValue,
  xmlElements,
  xmlEmpty,
  xmlEmptyElement,
  xmlText,
  xmlTextElement,
} from "./xml/index.js";

const ADDRESS_BOOK_NAME = "Bondery";
const ADDRESS_BOOK_DESCRIPTION = "Your Bondery contacts";
const CARD_CONTENT_TYPE = "text/vcard; charset=utf-8";

interface PropertyEntry {
  name: QName;
  value: XmlValue;
}

const COLLECTION = xmlEmptyElement(davName("collection"));

function hrefValue(href: string): XmlValue {
  return xmlElements(xmlTextElement(davName("href"), href));
}

function privilege(name: string): XmlElement {
  return { name: davName("privilege"), value: xmlElements(xmlEmptyElement(davName(name))) };
}

/**
 * What a device may do: read, and write cards with PUT (`bind` creates one, `write-content`
 * edits one) and DELETE (`unbind`). `write-properties` is absent because `PROPPATCH` answers 403
 * for every property.
 */
const PRIVILEGE_NAMES = [
  "read",
  "write",
  "write-content",
  "bind",
  "unbind",
  "read-current-user-privilege-set",
] as const;

function supportedReport(name: QName): XmlElement {
  return {
    name: davName("supported-report"),
    value: xmlElements({
      name: davName("report"),
      value: xmlElements(xmlEmptyElement(name)),
    }),
  };
}

/** `current-user-principal` and `principal-URL` on the resources that answer them. */
function principalEntries(userId: string): PropertyEntry[] {
  const value = hrefValue(principalHref(userId));
  return [
    { name: davName("current-user-principal"), value },
    { name: davName("principal-URL"), value },
  ];
}

function rootProperties(userId: string): PropertyEntry[] {
  return [
    { name: davName("resourcetype"), value: xmlElements(COLLECTION) },
    ...principalEntries(userId),
    { name: davName("displayname"), value: xmlText(ADDRESS_BOOK_NAME) },
  ];
}

function principalProperties(userId: string, email: string): PropertyEntry[] {
  return [
    {
      name: davName("resourcetype"),
      value: xmlElements(COLLECTION, xmlEmptyElement(davName("principal"))),
    },
    { name: cardName("addressbook-home-set"), value: hrefValue(homeHref(userId)) },
    ...principalEntries(userId),
    { name: davName("displayname"), value: xmlText(email) },
  ];
}

function homeProperties(userId: string): PropertyEntry[] {
  return [
    { name: davName("resourcetype"), value: xmlElements(COLLECTION) },
    { name: davName("displayname"), value: xmlText(ADDRESS_BOOK_NAME) },
    { name: davName("current-user-principal"), value: hrefValue(principalHref(userId)) },
    { name: davName("owner"), value: hrefValue(principalHref(userId)) },
  ];
}

/**
 * The address book. `sync-token` and the CTag are the same string. `getetag` is absent for
 * collections.
 */
function addressBookProperties(userId: string, ctag: string): PropertyEntry[] {
  return [
    {
      name: davName("resourcetype"),
      value: xmlElements(COLLECTION, xmlEmptyElement(cardName("addressbook"))),
    },
    { name: davName("displayname"), value: xmlText(ADDRESS_BOOK_NAME) },
    { name: cardName("addressbook-description"), value: xmlText(ADDRESS_BOOK_DESCRIPTION) },
    { name: csName("getctag"), value: xmlText(ctag) },
    { name: davName("sync-token"), value: xmlText(ctag) },
    {
      name: davName("supported-report-set"),
      value: xmlElements(
        supportedReport(cardName("addressbook-multiget")),
        supportedReport(cardName("addressbook-query")),
        supportedReport(davName("sync-collection")),
      ),
    },
    {
      name: cardName("supported-address-data"),
      value: xmlElements({
        attributes: { "content-type": "text/vcard", version: "3.0" },
        name: cardName("address-data-type"),
        value: xmlEmpty,
      }),
    },
    {
      name: davName("current-user-privilege-set"),
      value: xmlElements(...PRIVILEGE_NAMES.map(privilege)),
    },
    {
      name: cardName("max-resource-size"),
      value: xmlText(String(CARDDAV_LIMITS.vcardBodyMaxBytes)),
    },
    { name: davName("owner"), value: hrefValue(principalHref(userId)) },
    { name: davName("current-user-principal"), value: hrefValue(principalHref(userId)) },
  ];
}

/** A card. `addressData` is set by the REPORTs that render the vCard. */
function cardProperties(etag: string, addressData?: string): PropertyEntry[] {
  return [
    { name: davName("getetag"), value: xmlText(etag) },
    { name: davName("getcontenttype"), value: xmlText(CARD_CONTENT_TYPE) },
    { name: davName("resourcetype"), value: xmlEmpty },
    {
      name: davName("current-user-privilege-set"),
      value: xmlElements(...PRIVILEGE_NAMES.map(privilege)),
    },
    ...(addressData === undefined
      ? []
      : [{ name: cardName("address-data"), value: xmlText(addressData) }]),
  ];
}

function hasEntry(defined: PropertyEntry[], name: QName): boolean {
  return defined.some((entry) => sameQName(entry.name, name));
}

/**
 * Splits the defined properties by what the client asked for.
 *
 * - `prop`: each requested name, answered 200 when defined and 404 when not.
 * - `allprop`: every defined property. A name in `include` that is not defined answers 404.
 * - `propname`: every defined name, with no value.
 */
function selectProperties(request: PropfindRequest, defined: PropertyEntry[]): DavPropstat[] {
  if (request.kind === "propname") {
    return [{ props: defined.map(({ name }) => ({ name, value: xmlEmpty })), status: 200 }];
  }

  const requested = request.kind === "prop" ? request.props : request.include;
  const missing = requested.filter((name) => !hasEntry(defined, name));
  const found =
    request.kind === "allprop"
      ? defined
      : defined.filter((entry) => requested.some((name) => sameQName(entry.name, name)));

  const propstats: DavPropstat[] = [{ props: found, status: 200 }];
  const uniqueMissing = missing.filter(
    (name, index) => missing.findIndex((other) => sameQName(other, name)) === index,
  );
  if (uniqueMissing.length > 0) {
    propstats.push({
      props: uniqueMissing.map((name) => ({ name, value: xmlEmpty })),
      status: 404,
    });
  }
  return propstats;
}

export {
  addressBookProperties,
  cardProperties,
  homeProperties,
  principalProperties,
  rootProperties,
  selectProperties,
};

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type ContactDetail,
  canAddDetail,
  createDetail,
  getDetailError,
  LINK_NETWORKS,
  type LinkDetail,
  resolveLink,
  switchNetwork,
  toContactFields,
} from "./contactDetails";

const PREFIX = "+44";

const link = (value: string, network: LinkDetail["network"] = "linkedin"): LinkDetail => ({
  id: `${network}-${value}`,
  kind: "link",
  network,
  prefix: "",
  value,
});
const email = (value: string): ContactDetail => ({ id: value, kind: "email", value });
const phone = (value: string, prefix = ""): ContactDetail => ({
  id: value,
  kind: "phone",
  prefix,
  value,
});

describe("a pasted or typed link", () => {
  it("sets its own network and keeps only the username", () => {
    const resolved = resolveLink(link("https://www.instagram.com/ada.lovelace/?igsh=1"));
    assert.equal(resolved.network, "instagram");
    assert.equal(resolved.value, "ada.lovelace");
  });

  it("splits a WhatsApp link in a country code and a number", () => {
    const resolved = resolveLink(link("https://wa.me/447700900123"));
    assert.equal(resolved.network, "whatsapp");
    assert.equal(resolved.prefix, "+44");
    assert.equal(resolved.value, "7700900123");
  });

  it("becomes a website when no network matches", () => {
    assert.equal(resolveLink(link("https://ada.dev")).network, "website");
  });

  it("leaves a username with a dot on the chosen network", () => {
    const typed = link("ada.lovelace", "instagram");
    assert.equal(resolveLink(typed), typed);
  });
});

describe("the network picker", () => {
  it("keeps a username but not when the next network takes a number", () => {
    assert.equal(switchNetwork(link("ada"), "instagram").value, "ada");
    assert.equal(switchNetwork(link("ada"), "signal").value, "");
  });

  it("starts a new link with the first free network and stops when all are used", () => {
    const details: ContactDetail[] = [];
    for (const network of LINK_NETWORKS) {
      assert.equal(canAddDetail(details, "link"), true);
      const next = createDetail("link", details);
      assert.equal(next.kind === "link" && next.network, network);
      details.push(next);
    }
    assert.equal(canAddDetail(details, "link"), false);
  });
});

describe("errors", () => {
  const errorOf = (detail: ContactDetail, others: ContactDetail[] = []) =>
    getDetailError(detail, [detail, ...others], PREFIX);

  it("ignores empty fields", () => {
    for (const detail of [email(" "), phone(""), link("")]) {
      assert.equal(errorOf(detail), null);
    }
  });

  it("finds an incomplete email, phone number and website", () => {
    assert.equal(errorOf(email("ada@example")), "email");
    assert.equal(errorOf(phone("12")), "phone");
    assert.equal(errorOf(link("123", "whatsapp")), "phone");
    assert.equal(errorOf(link("ada", "website")), "website");
  });

  it("accepts complete values", () => {
    const valid = [email("ada@example.com"), phone("20 7946 0018"), link("ada-lovelace")];
    for (const detail of valid) {
      assert.equal(errorOf(detail), null);
    }
  });

  it("finds a second link for one network, also before the link is resolved", () => {
    const first = link("ada", "instagram");
    assert.equal(errorOf(link("https://instagram.com/lovelace"), [first]), "linkTaken");
    assert.equal(errorOf(link("lovelace"), [first]), null);
  });
});

describe("the create request", () => {
  it("holds the filled-in details only", () => {
    const fields = toContactFields(
      [
        phone("20 7946 0018"),
        phone("5551234567", "+1"),
        phone(""),
        email(" ada@example.com "),
        link("https://instagram.com/ada.lovelace"),
        link("7700900123", "whatsapp"),
        link("", "signal"),
      ],
      PREFIX,
    );
    assert.deepEqual(fields, {
      emails: [{ preferred: true, type: "home", value: "ada@example.com" }],
      instagram: "ada.lovelace",
      phones: [
        { preferred: true, prefix: "+44", type: "mobile", value: "2079460018" },
        { preferred: false, prefix: "+1", type: "mobile", value: "5551234567" },
      ],
      whatsapp: "+447700900123",
    });
  });

  it("is empty when there are no details", () => {
    assert.deepEqual(toContactFields([], PREFIX), {});
  });
});

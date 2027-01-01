import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildChatPage,
  parsePageShotsOptions,
  parseStep,
  resolvePath,
} from "./page-shots-options.ts";

const NOT_VALID = /not valid/u;
const NEEDS_VALUE = /needs a value/u;
const NOT_ONE_OF = /not one of/u;
const TOO_MANY = /too many/u;
const PHONES_THEN_WIDE = /phones[\s\S]*a\.png[\s\S]*class="shots wide"[\s\S]*b\.png/u;

describe("resolvePath", () => {
  it("reads a bare name as an app page, or as a public page when signed out", () => {
    assert.equal(resolvePath("settings/connections", false), "/app/settings/connections");
    assert.equal(resolvePath("login", true), "/login");
    assert.equal(resolvePath("/dev/store-shots", false), "/dev/store-shots");
  });

  it("restores a path that Git Bash rewrote", () => {
    assert.equal(resolvePath("C:/Program Files/Git/app/people", false), "/app/people");
  });
});

describe("parseStep", () => {
  it("keeps colons in a name and splits a fill at the first equals sign", () => {
    assert.deepEqual(parseStep("click:Zapier: more actions"), {
      kind: "click",
      target: "Zapier: more actions",
    });
    assert.deepEqual(parseStep("fill:Label=a=b"), { kind: "fill", target: "Label", value: "a=b" });
    assert.deepEqual(parseStep("type:https://ada.dev"), {
      kind: "type",
      target: "https://ada.dev",
    });
  });

  it("rejects an unknown step", () => {
    assert.throws(() => parseStep("drag:Card"), NOT_VALID);
    assert.throws(() => parseStep("fill:Label"), NEEDS_VALUE);
  });
});

describe("parsePageShotsOptions", () => {
  it("captures each page in every size and theme", () => {
    const { shots } = parsePageShotsOptions(["--", "people", "map", "--theme", "light,dark"]);
    assert.equal(shots.length, 8);
    assert.equal(shots[0].name, "app-people-phone-light");
    assert.equal(new Set(shots.map((shot) => shot.name)).size, 8);
  });

  it("accepts a custom size and rejects an unknown one", () => {
    const { shots } = parsePageShotsOptions(["people", "--size", "412x915"]);
    assert.equal(shots[0].width, 412);
    assert.throws(() => parsePageShotsOptions(["people", "--size", "watch"]), NOT_ONE_OF);
  });

  it("captures each page as each device, and as a computer without one", () => {
    const { shots } = parsePageShotsOptions([
      "login",
      "--size",
      "phone",
      "--device",
      "iphone,android",
    ]);
    assert.deepEqual(
      shots.map((shot) => shot.device),
      ["iphone", "android"],
    );
    assert.equal(shots[0].name, "app-login-phone-iphone-light");
    assert.equal(parsePageShotsOptions(["login"]).shots[0].device, undefined);
    assert.throws(() => parsePageShotsOptions(["login", "--device", "nokia"]), NOT_ONE_OF);
  });

  it("stops before a run that the chat cannot show", () => {
    const pages = Array.from({ length: 17 }, (_, index) => `page-${index}`);
    assert.throws(() => parsePageShotsOptions(pages), TOO_MANY);
  });
});

describe("buildChatPage", () => {
  it("separates phone and wide shots and escapes labels", () => {
    const html = buildChatPage([
      { file: "a.png", label: "<b>", width: 390 },
      { file: "b.png", label: "wide", width: 1280 },
    ]);
    assert.match(html, PHONES_THEN_WIDE);
    assert.ok(html.includes("&lt;b&gt;"));
  });
});

describe("--notifications", () => {
  it("is off unless it is asked for", () => {
    assert.equal(parsePageShotsOptions(["people"]).hasNotifications, false);
    assert.equal(parsePageShotsOptions(["people", "--notifications"]).hasNotifications, true);
  });
});

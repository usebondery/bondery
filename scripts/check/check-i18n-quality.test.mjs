import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { auditCatalogs } from "../../packages/translations/scripts/lib/i18n-audit.mjs";
import {
  hasProfileMarker,
  isEnglishLeftover,
  isKeepAsIs,
  scriptProblems,
  serbianCyrillicToLatin,
} from "../../packages/translations/scripts/lib/i18n-quality.mjs";

const allowlist = new Set(["GitHub", "JSON", "{app}"]);

function catalogsFrom(entries) {
  return Object.fromEntries(
    Object.entries(entries).map(([locale, leaves]) => [locale, new Map(Object.entries(leaves))]),
  );
}

describe("keep-as-is and leftovers", () => {
  it("treats brand names, placeholders, and allowlisted values as keep-as-is", () => {
    assert.equal(isKeepAsIs("GitHub", allowlist), true);
    assert.equal(isKeepAsIs("{app}", allowlist), true);
    assert.equal(isKeepAsIs("Bondery", allowlist), true);
    assert.equal(isKeepAsIs("<1m", allowlist), true);
    assert.equal(isKeepAsIs("{count}d", allowlist), true);
    assert.equal(
      isKeepAsIs("following.json, followers_*.json and close_friends.json", allowlist),
      true,
    );
    assert.equal(
      isKeepAsIs("following.json, followers_*.json и close_friends.json", allowlist),
      true,
    );
    assert.equal(isKeepAsIs("Sign out", allowlist), false);
  });

  it("flags a copied English sentence and ignores a real translation", () => {
    assert.equal(isEnglishLeftover("Sign out", "Sign out", allowlist), true);
    assert.equal(
      isEnglishLeftover(
        "Upload the .vcf file in the next step.",
        "Upload the .vcf file in the next step",
        allowlist,
      ),
      true,
    );
    assert.equal(isEnglishLeftover("December 10", "December 10.", allowlist), false);
    assert.equal(isEnglishLeftover("Sign out", "Wyloguj się", allowlist), false);
    assert.equal(isEnglishLeftover("GitHub", "GitHub", allowlist), false);
    assert.equal(
      isEnglishLeftover(
        "After upload, we check which contacts already exist. If they do not exist, you can choose to add them.",
        "After upload, we check which stiki already exist. If they do not exist, you can choose to add them.",
        allowlist,
      ),
      true,
    );
    assert.equal(
      isEnglishLeftover(
        'Open <exportLink>email.seznam.cz/?&c=abook</exportLink>. The "{label}" page opens.',
        'Open <exportLink>email.seznam.cz/?&c=abook</exportLink>. De pagina "{label}" wordt geopend.',
        allowlist,
      ),
      false,
    );
  });
});

describe("script rules", () => {
  it("rejects Cyrillic in Serbian and Russian letters in Ukrainian", () => {
    assert.equal(scriptProblems("sr", "Search", "Претрага", allowlist).length, 1);
    assert.equal(scriptProblems("sr", "Search", "Pretraga", allowlist).length, 0);
    assert.equal(scriptProblems("uk", "Search", "Поискы", allowlist).length, 1);
    assert.equal(scriptProblems("uk", "Search", "Пошук", allowlist).length, 0);
    assert.equal(scriptProblems("bg", "Search", "этот текст", allowlist).length, 1);
    assert.equal(scriptProblems("sr", "Full access", "Pełny pristup", allowlist).length, 1);
    assert.equal(scriptProblems("hr", "Cancel", "Odustani", allowlist).length, 0);
  });

  it("transliterates Serbian Cyrillic to Latin", () => {
    assert.equal(serbianCyrillicToLatin("Претрага"), "Pretraga");
    assert.equal(serbianCyrillicToLatin("Љубав"), "Ljubav");
  });
});

describe("auditCatalogs copies and leftovers", () => {
  it("fails leftovers, Bulgarian copies of Russian, and Serbian copies of German", () => {
    const catalogs = catalogsFrom({
      bg: {
        "common.json::github": "GitHub",
        "common.json::save": "Сохранить изменения в профиле",
      },
      de: {
        "common.json::github": "GitHub",
        "common.json::save": "Änderungen speichern jetzt",
      },
      en: {
        "common.json::github": "GitHub",
        "common.json::save": "Save changes",
      },
      pl: {
        "common.json::github": "GitHub",
        "common.json::save": "Save changes",
      },
      ru: {
        "common.json::github": "GitHub",
        "common.json::save": "Сохранить изменения в профиле",
      },
      sr: {
        "common.json::github": "GitHub",
        "common.json::save": "Änderungen speichern jetzt",
      },
    });
    const { failures } = auditCatalogs({
      allowlist,
      catalogs,
      locales: ["en", "pl", "bg", "ru", "sr", "de"],
    });
    assert.equal(
      failures.some((failure) => failure.kind === "english-leftover" && failure.locale === "pl"),
      true,
    );
    assert.equal(
      failures.some((failure) => failure.kind === "cross-locale-copy" && failure.locale === "bg"),
      true,
    );
    assert.equal(
      failures.some((failure) => failure.kind === "cross-locale-copy" && failure.locale === "sr"),
      true,
    );
  });

  it("stays silent on translated copy and reports neighbor overlap without failing", () => {
    const catalogs = catalogsFrom({
      en: { "common.json::save": "Save changes now please" },
      hr: { "common.json::save": "Spremi izmjene sada molim" },
      sr: { "common.json::save": "Spremi izmjene sada molim" },
    });
    const { failures, neighborReports } = auditCatalogs({
      allowlist,
      catalogs,
      locales: ["en", "hr", "sr"],
    });
    assert.equal(failures.length, 0);
    assert.equal(
      neighborReports.some((report) => report.left === "hr" && report.right === "sr"),
      true,
    );
  });
});

describe("auditCatalogs markers and plurals", () => {
  it("matches profile markers as whole words", () => {
    assert.equal(hasProfileMarker("italijanski", "talijanski"), false);
    assert.equal(hasProfileMarker("talijanski", "talijanski"), true);
    const catalogs = catalogsFrom({
      en: { "features/sections/Languages.json::it": "Italian" },
      hr: { "features/sections/Languages.json::it": "talijanski" },
      sr: { "features/sections/Languages.json::it": "italijanski" },
    });
    const { failures } = auditCatalogs({
      allowlist,
      catalogs,
      locales: ["en", "sr", "hr"],
    });
    assert.equal(
      failures.some((failure) => failure.kind === "profile-marker"),
      false,
    );
  });

  it("fails unused plural keys and extra-key Russian copies", () => {
    const catalogs = catalogsFrom({
      bg: {
        "common.json::count_many": "{count} человек",
        "common.json::count_one": "{count} човек",
        "common.json::count_other": "{count} човека",
      },
      en: {
        "common.json::count_one": "{count} person",
        "common.json::count_other": "{count} people",
      },
      ru: {
        "common.json::count_many": "{count} человек",
        "common.json::count_one": "{count} человек",
        "common.json::count_other": "{count} человека",
      },
    });
    const { failures } = auditCatalogs({
      allowlist,
      catalogs,
      locales: ["en", "bg", "ru"],
    });
    assert.equal(
      failures.some((failure) => failure.kind === "unused-plural" && failure.locale === "bg"),
      true,
    );
  });
});

describe("auditCatalogs mixed leftovers and brands", () => {
  it("fails mixed English leftovers, dropped brand names, and Slovenian copies of Slovak", () => {
    const catalogs = catalogsFrom({
      en: {
        "common.json::help":
          "After upload, we check which contacts already exist. If they do not exist, you can choose to add them.",
        "common.json::instagram": "Instagram",
        "common.json::save": "Save changes now please",
      },
      sk: {
        "common.json::help": "Po nahratí skontrolujeme, ktoré kontakty už existujú.",
        "common.json::instagram": "Instagram",
        "common.json::save": "Zmeny boli úspešne uložené v profile",
      },
      sl: {
        "common.json::help":
          "After upload, we check which stiki already exist. If they do not exist, you can choose to add them.",
        "common.json::instagram": "Insétiquetteram",
        "common.json::save": "Zmeny boli úspešne uložené v profile",
      },
    });
    const { failures } = auditCatalogs({
      allowlist,
      catalogs,
      locales: ["en", "sl", "sk"],
    });
    assert.equal(
      failures.some((failure) => failure.kind === "english-leftover" && failure.locale === "sl"),
      true,
    );
    assert.equal(
      failures.some((failure) => failure.kind === "missing-brand" && failure.locale === "sl"),
      true,
    );
    assert.equal(
      failures.some((failure) => failure.kind === "cross-locale-copy" && failure.locale === "sl"),
      true,
    );
  });

  it("accepts a case ending on a brand name", () => {
    const catalogs = catalogsFrom({
      en: { "common.json::sync": "Sync Bondery contacts" },
      et: { "common.json::sync": "Sünkrooni Bonderi kontaktid" },
    });
    const { failures } = auditCatalogs({
      allowlist,
      catalogs,
      locales: ["en", "et"],
    });
    assert.equal(
      failures.some((failure) => failure.kind === "missing-brand"),
      false,
    );
  });
});

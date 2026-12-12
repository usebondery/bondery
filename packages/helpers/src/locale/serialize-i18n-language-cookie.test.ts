import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { serializeI18nLanguageCookie } from "#locale/serialize-i18n-language-cookie.js";

describe("serializeI18nLanguageCookie", () => {
  it("omits domain when unset (host-only cookie)", () => {
    assert.equal(
      serializeI18nLanguageCookie("cs", { secure: true }),
      "i18next=cs;path=/;max-age=31536000;SameSite=Lax;Secure",
    );
  });

  it("includes domain for parent-domain sharing", () => {
    assert.equal(
      serializeI18nLanguageCookie("de", { domain: "usebondery.com", secure: true }),
      "i18next=de;path=/;max-age=31536000;SameSite=Lax;domain=usebondery.com;Secure",
    );
  });
});

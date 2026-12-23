import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDavx5Link } from "./davx5Link.js";

describe("buildDavx5Link", () => {
  it("builds the link from the server URL", () => {
    assert.equal(
      buildDavx5Link({
        password: "pw",
        serverUrl: "https://api.usebondery.com/dav/",
        username: "user-id",
      }),
      "davx5://user-id:pw@api.usebondery.com/dav/",
    );
  });

  it("encodes special characters in the username and the password", () => {
    const link = buildDavx5Link({
      password: "p@ss:w/rd?#%&",
      serverUrl: "https://api.usebondery.com/dav/",
      username: "a b@c",
    });
    assert.equal(link, "davx5://a%20b%40c:p%40ss%3Aw%2Frd%3F%23%25%26@api.usebondery.com/dav/");
  });

  it("keeps a non-default port and a different host", () => {
    assert.equal(
      buildDavx5Link({
        password: "pw",
        serverUrl: "https://api.beta.example.test:8443/dav/",
        username: "u",
      }),
      "davx5://u:pw@api.beta.example.test:8443/dav/",
    );
  });

  it("parses back to the original credentials", () => {
    const password = "ü€ p/a:s@s";
    const link = buildDavx5Link({
      password,
      serverUrl: "https://host.test/dav/",
      username: "name",
    });
    const parsed = new URL(link.replace("davx5://", "https://"));
    assert.equal(decodeURIComponent(parsed.password), password);
    assert.equal(decodeURIComponent(parsed.username), "name");
    assert.equal(parsed.host, "host.test");
  });
});

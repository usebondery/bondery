/** Real sockets on loopback: a mock would not notice a Node release that ignores `blockList`. */
import assert from "node:assert/strict";
import { createServer, type RequestListener, type Server } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { type AddressInfo, BlockList, type LookupFunction } from "node:net";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { createCertificateAuthority, issueServerCertificate } from "../infra-secrets/x509.js";
import {
  fetchUntrustedUrl,
  OutboundRequestError,
  setOutboundTransportForTests,
} from "./outbound-fetch.js";

const MAX_BYTES = 1000;
const REDIRECT_PATH = /^\/redirect\/(?<count>\d+)$/u;

let http: Server;
let https: Server;
let httpPort: number;
let httpsPort: number;
let ca: string;
let hits: string[] = [];

/** Every name resolves to loopback, like an attacker's DNS server that rebinds. */
const resolveToLoopback: LookupFunction = (_host, options, callback) => {
  if (options.all) {
    callback(null, [{ address: "127.0.0.1", family: 4 }]);
  } else {
    callback(null, "127.0.0.1", 4);
  }
};

const handler: RequestListener = (request, response) => {
  const path = request.url ?? "/";
  hits.push(path);
  const redirects = REDIRECT_PATH.exec(path)?.groups?.["count"];
  if (redirects) {
    const left = Number(redirects) - 1;
    response.writeHead(302, { location: left === 0 ? "/ok" : `/redirect/${left}` }).end();
  } else if (path === "/to-http") {
    response.writeHead(302, { location: `http://photos.test:${httpPort}/ok` }).end();
  } else if (path === "/to-file") {
    response.writeHead(302, { location: "file:///etc/passwd" }).end();
  } else if (path === "/large-declared") {
    response.writeHead(200, { "content-length": String(MAX_BYTES + 1) });
    response.end(Buffer.alloc(MAX_BYTES + 1));
  } else if (path === "/large-chunked") {
    response.writeHead(200);
    response.write(Buffer.alloc(MAX_BYTES));
    response.end(Buffer.alloc(MAX_BYTES));
  } else if (path === "/slow-body") {
    response.writeHead(200);
    response.write("a");
  } else if (path === "/missing") {
    response.writeHead(404).end();
  } else {
    response.writeHead(200, { "content-type": "Image/PNG; charset=binary" }).end("ok");
  }
};

function listen(server: Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port));
  });
}

function fetchTest(url: string, timeoutMs = 3000) {
  return fetchUntrustedUrl(url, { accept: "image/*", maxBytes: MAX_BYTES, timeoutMs });
}

/** The reason a URL is refused, or null when the fetch succeeds. */
async function refusalReason(url: string, timeoutMs?: number): Promise<string | null> {
  try {
    await fetchTest(url, timeoutMs);
    return null;
  } catch (error) {
    if (error instanceof OutboundRequestError) {
      return error.reason;
    }
    throw error;
  }
}

before(async () => {
  const authority = await createCertificateAuthority({ commonName: "test CA", validityDays: 2 });
  const leaf = await issueServerCertificate({
    authority,
    commonName: "photos.test",
    names: { dns: ["photos.test"], ip: [] },
    validityDays: 2,
  });
  ca = authority.certificatePem;
  http = createServer(handler);
  https = createHttpsServer({ cert: leaf.certificatePem, key: leaf.privateKeyPem }, handler);
  [httpPort, httpsPort] = await Promise.all([listen(http), listen(https)]);
});

beforeEach(() => {
  hits = [];
});

afterEach(() => {
  setOutboundTransportForTests(null);
});

after(() => {
  for (const server of [http, https]) {
    server.closeAllConnections();
    server.close();
  }
});

describe("fetchUntrustedUrl address check", () => {
  it("refuses loopback in every spelling over http and https", async () => {
    const hosts = ["127.0.0.1", "2130706433", "0x7f.1", "localhost", "[::1]"];
    hosts.push("[::ffff:127.0.0.1]", "[64:ff9b::7f00:1]", "0.0.0.0");
    for (const host of hosts) {
      for (const url of [`http://${host}:${httpPort}/ok`, `https://${host}:${httpsPort}/ok`]) {
        assert.equal(await refusalReason(url), "blocked_address", url);
      }
    }
    assert.deepEqual(hits, []);
  });

  it("refuses a public name that resolves to a private address over http and https", async () => {
    setOutboundTransportForTests({ ca, lookup: resolveToLoopback });
    for (const url of [
      `http://photos.test:${httpPort}/ok`,
      `https://photos.test:${httpsPort}/ok`,
    ]) {
      assert.equal(await refusalReason(url), "blocked_address", url);
    }
    assert.deepEqual(hits, []);
  });

  it("refuses a redirect to a private address", async () => {
    const blockList = new BlockList();
    blockList.addAddress("169.254.169.254");
    const metadata = createServer((_request, response) => {
      response.writeHead(302, { location: "http://169.254.169.254/latest/meta-data/" }).end();
    });
    const port = await listen(metadata);
    setOutboundTransportForTests({ blockList });
    assert.equal(await refusalReason(`http://127.0.0.1:${port}/`), "blocked_address");
    metadata.close();
  });
});

describe("fetchUntrustedUrl limits", () => {
  beforeEach(() => {
    setOutboundTransportForTests({ blockList: new BlockList(), ca, lookup: resolveToLoopback });
  });

  it("returns the body and a clean media type over http and https", async () => {
    for (const base of [`http://photos.test:${httpPort}`, `https://photos.test:${httpsPort}`]) {
      const { bytes, contentType } = await fetchTest(`${base}/ok`);
      assert.equal(bytes.toString(), "ok");
      assert.equal(contentType, "image/png");
    }
  });

  it("refuses a certificate for another host", async () => {
    assert.equal(await refusalReason(`https://other.test:${httpsPort}/ok`), "network_error");
    assert.deepEqual(hits, []);
  });

  it("follows three redirects and refuses a fourth", async () => {
    const base = `http://photos.test:${httpPort}`;
    assert.equal((await fetchTest(`${base}/redirect/3`)).bytes.toString(), "ok");
    assert.equal(await refusalReason(`${base}/redirect/4`), "too_many_redirects");
  });

  it("refuses a redirect to a weaker or unknown scheme", async () => {
    assert.equal(
      await refusalReason(`https://photos.test:${httpsPort}/to-http`),
      "insecure_redirect",
    );
    assert.equal(await refusalReason(`http://photos.test:${httpPort}/to-file`), "invalid_url");
  });

  it("stops at the byte cap with and without a declared length", async () => {
    assert.equal(await refusalReason(`http://photos.test:${httpPort}/large-declared`), "too_large");
    assert.equal(await refusalReason(`http://photos.test:${httpPort}/large-chunked`), "too_large");
  });

  it("applies the deadline to the body", async () => {
    assert.equal(await refusalReason(`http://photos.test:${httpPort}/slow-body`, 200), "timeout");
  });

  it("refuses an error status, a bad scheme and credentials in the URL", async () => {
    assert.equal(await refusalReason(`http://photos.test:${httpPort}/missing`), "bad_status");
    for (const url of ["", "httpx://a", "file:///etc/passwd", "//a/b", "http://u:p@photos.test/"]) {
      assert.equal(await refusalReason(url), "invalid_url");
    }
  });
});

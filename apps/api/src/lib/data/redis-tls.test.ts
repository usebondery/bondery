import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { createServer, type Server } from "node:tls";

import { createCertificateAuthority, issueServerCertificate } from "../infra-secrets/x509.js";
import { REDIS_TLS_CA_FILE_ENV } from "./redis-connection-options.js";
import { inspectRedisTls } from "./redis-tls.js";

const TLSV1_PATTERN = /^TLSv1\.[23]$/u;

describe("inspectRedisTls", () => {
  it("returns no TLS for a plain redis URL", async () => {
    const inspection = await inspectRedisTls("redis://127.0.0.1:26636", {});
    assert.deepEqual(inspection, {
      certificateDaysLeft: null,
      mutualTls: false,
      tls: false,
      version: null,
    });
  });

  describe("rediss", () => {
    let dir: string;
    let caFile: string;
    let server: Server;
    let port: number;

    before(async () => {
      dir = await mkdtemp(join(tmpdir(), "bondery-redis-tls-"));
      const authority = await createCertificateAuthority({
        commonName: "test CA",
        validityDays: 30,
      });
      const leaf = await issueServerCertificate({
        authority,
        commonName: "redis",
        names: { dns: ["localhost"], ip: ["127.0.0.1"] },
        validityDays: 30,
      });
      caFile = join(dir, "ca.crt");
      await writeFile(caFile, authority.certificatePem);
      server = createServer({ cert: leaf.certificatePem, key: leaf.privateKeyPem }, (socket) => {
        socket.end();
      });
      await new Promise<void>((resolve) => {
        server.listen(0, "127.0.0.1", resolve);
      });
      const address = server.address();
      assert.ok(address && typeof address === "object");
      ({ port } = address);
    });

    after(async () => {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
      await rm(dir, { force: true, recursive: true });
    });

    it("inspects TLS when Redis is reached by IP", async () => {
      const inspection = await inspectRedisTls(`rediss://127.0.0.1:${port}`, {
        [REDIS_TLS_CA_FILE_ENV]: caFile,
      });
      assert.equal(inspection.tls, true);
      assert.match(inspection.version ?? "", TLSV1_PATTERN);
      assert.ok(inspection.certificateDaysLeft !== null && inspection.certificateDaysLeft >= 29);
    });

    it("inspects TLS when Redis is reached by host name", async () => {
      const inspection = await inspectRedisTls(`rediss://localhost:${port}`, {
        [REDIS_TLS_CA_FILE_ENV]: caFile,
      });
      assert.equal(inspection.tls, true);
      assert.match(inspection.version ?? "", TLSV1_PATTERN);
    });
  });
});

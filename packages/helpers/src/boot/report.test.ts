import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BootReporter,
  createDefaultWriter,
  readNextBoundOrigin,
  readNextProcessStartTime,
} from "#boot/report.js";

const ESC = String.fromCharCode(0x1b);
const ANSI_ESCAPE = new RegExp(`${ESC}\\[`, "u");
const ANSI_COLOR = new RegExp(`${ESC}\\[[0-9;]*m`, "gu");
const ELAPSED_MS = /\(\d+ms\)/u;
const READY_SECONDS = /Ready in \d+\.\ds/u;
const READY_ZERO_MS = /Ready in 0ms/u;
const HEADER_TITLE = /Bondery API 1\.0\.0/u;
const STEP_NAME = /Test step/u;
const CHECK_STEP = /✓ Test step/u;
const SPINNER_FRAME = /⠋/u;
const FAIL_STEP = /✗ Test step: Test error/u;
const BOX_TOP = /╭─/u;
const BOX_BOTTOM = /╰─/u;
const LOCAL_URL = /URL: https:\/\/localhost:3000/u;
const DONE_LABEL_STEP = /✓ Generated icons \(\d+ms\)/u;
const CARRIAGE_RETURN = /\r/u;
const DOCS_URL = /Docs: https:\/\/example\.com\/docs/u;

type Capture = {
  output: string[];
  writeSync: (fd: number, buffer: Uint8Array) => number;
};

function createCapture(): Capture {
  const output: string[] = [];
  const writeSync = (_fd: number, buffer: Uint8Array) => {
    output.push(new TextDecoder().decode(buffer));
    return buffer.length;
  };
  return { output, writeSync };
}

function reporter(interactive: boolean, capture: Capture, startedAt?: number): BootReporter {
  return new BootReporter({ interactive, startedAt, writeSync: capture.writeSync });
}

/** Read the Next.js origin env var. The key is not a Bondery env var. */
function readOriginEnv(): string | undefined {
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: Next.js sets the variable at server start and it is not a Bondery env var
  return process.env["__NEXT_PRIVATE_ORIGIN"];
}

/** Write or clear the Next.js origin env var. The key is not a Bondery env var. */
function writeOriginEnv(value: string | undefined): void {
  if (value === undefined) {
    // biome-ignore lint/suspicious/noUndeclaredEnvVars: Next.js sets the variable at server start and it is not a Bondery env var
    delete process.env["__NEXT_PRIVATE_ORIGIN"];
    return;
  }
  process.env["__NEXT_PRIVATE_ORIGIN"] = value;
}

/** Read the Next.js start-time env var. The key is not a Bondery env var. */
function readStartEnv(): string | undefined {
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: Next.js sets the variable at server start and it is not a Bondery env var
  return process.env["NEXT_PRIVATE_START_TIME"];
}

/** Write or clear the Next.js start-time env var. The key is not a Bondery env var. */
function writeStartEnv(value: string | undefined): void {
  if (value === undefined) {
    // biome-ignore lint/suspicious/noUndeclaredEnvVars: Next.js sets the variable at server start and it is not a Bondery env var
    delete process.env["NEXT_PRIVATE_START_TIME"];
    return;
  }
  process.env["NEXT_PRIVATE_START_TIME"] = value;
}

describe("boot reporter header", () => {
  it("prints header with version", () => {
    const capture = createCapture();
    reporter(true, capture).header("Bondery API 1.0.0");
    assert.match(capture.output[0] ?? "", HEADER_TITLE);
  });

  it("prints start message", () => {
    const capture = createCapture();
    reporter(true, capture).startMessage("Starting the API server...");
    assert.equal(capture.output[0], "Starting the API server...\n");
  });

  it("writes a plain line when not interactive", () => {
    const capture = createCapture();
    reporter(false, capture).line("Certificate expires soon");
    assert.equal(capture.output[0], "Certificate expires soon\n");
    assert.doesNotMatch(capture.output[0] ?? "", ANSI_ESCAPE);
  });
});

describe("boot reporter steps", () => {
  it("prints step progress with spinner on TTY", () => {
    const capture = createCapture();
    const boot = reporter(true, capture);
    boot.beginStep("Test step");
    assert.match(capture.output[0] ?? "", STEP_NAME);
    boot.endStep("Test step");
    const successLine = capture.output.find((line) => line.includes("✓"));
    assert.ok(successLine);
    assert.match(successLine.replace(ANSI_COLOR, ""), CHECK_STEP);
  });

  it("prints step progress without spinner on non-TTY", () => {
    const capture = createCapture();
    const boot = reporter(false, capture);
    boot.beginStep("Test step");
    boot.endStep("Test step");
    assert.match(capture.output[0] ?? "", CHECK_STEP);
    assert.doesNotMatch(capture.output[0] ?? "", SPINNER_FRAME);
  });

  it("prints elapsed time for steps", () => {
    const capture = createCapture();
    const boot = reporter(true, capture);
    boot.beginStep("Test step");
    boot.endStep("Test step");
    const successLine = capture.output.find((line) => line.includes("✓"));
    assert.ok(successLine);
    assert.match(successLine, ELAPSED_MS);
  });

  it("ends a step with a done label that differs from the active label", () => {
    const capture = createCapture();
    const boot = reporter(false, capture);
    boot.beginStep("Generating icons");
    boot.endStep("Generating icons", "Generated icons");
    assert.match(capture.output[0] ?? "", DONE_LABEL_STEP);
  });

  it("prints failed step with error", () => {
    const capture = createCapture();
    const boot = reporter(true, capture);
    boot.beginStep("Test step");
    boot.failStep("Test step", new Error("Test error"));
    const failLine = capture.output.find((line) => line.includes("✗"));
    assert.ok(failLine);
    assert.match(failLine.replace(ANSI_COLOR, ""), FAIL_STEP);
  });
});

describe("boot reporter summary", () => {
  it("prints boxed summary on TTY", () => {
    const capture = createCapture();
    reporter(true, capture).finish([
      "URL: https://localhost:3000",
      "Docs: https://example.com/docs",
    ]);
    const summary = capture.output.join("");
    assert.match(summary, BOX_TOP);
    assert.match(summary, LOCAL_URL);
    assert.match(summary, DOCS_URL);
    assert.match(summary, BOX_BOTTOM);
  });

  it("prints the box without ANSI when not interactive, so logs and ready probes keep it", () => {
    const capture = createCapture();
    reporter(false, capture).finish([
      "URL: https://localhost:3000",
      "Docs: https://example.com/docs",
    ]);
    const summary = capture.output.join("");
    assert.match(summary, BOX_TOP);
    assert.match(summary, LOCAL_URL);
    assert.match(summary, DOCS_URL);
    assert.doesNotMatch(summary, ANSI_ESCAPE);
  });

  it("colors a piped run without a spinner or a line redraw", () => {
    const capture = createCapture();
    const boot = new BootReporter({
      color: true,
      interactive: false,
      writeSync: capture.writeSync,
    });
    boot.header("Bondery Website 1.0.0");
    boot.beginStep("Test step");
    boot.endStep("Test step");
    boot.finish(["URL: https://localhost:3000"]);
    const output = capture.output.join("");
    assert.match(output, ANSI_ESCAPE);
    assert.match(output.replace(ANSI_COLOR, ""), BOX_TOP);
    assert.doesNotMatch(output, SPINNER_FRAME);
    assert.doesNotMatch(output, CARRIAGE_RETURN);
  });

  it("no ANSI escapes on non-TTY", () => {
    const capture = createCapture();
    const boot = reporter(false, capture);
    boot.header("Bondery API 1.0.0");
    boot.beginStep("Test step");
    boot.endStep("Test step");
    boot.finish(["URL: https://localhost:3000"]);
    assert.doesNotMatch(capture.output.join(""), ANSI_ESCAPE);
  });

  it("uses a past startedAt for the ready line", () => {
    const capture = createCapture();
    reporter(false, capture, Date.now() - 1500).finish([]);
    const summary = capture.output.join("");
    assert.match(summary, READY_SECONDS);
    assert.doesNotMatch(summary, READY_ZERO_MS);
  });
});

describe("createDefaultWriter", () => {
  const BYTES = new TextEncoder().encode("✓ ⠋ ┌─");

  function setup(platform: string, isTTY: boolean) {
    const viaStdout: Uint8Array[] = [];
    const viaFd: Uint8Array[] = [];
    const writer = createDefaultWriter({
      fsWrite: (_fd, buffer) => {
        viaFd.push(buffer);
        return buffer.length;
      },
      platform,
      stdout: {
        isTTY,
        write: (chunk) => {
          viaStdout.push(chunk);
        },
      },
    });
    return { viaFd, viaStdout, writer };
  }

  it("writes through stdout on a Windows console so glyphs are not decoded with the OEM code page", () => {
    const { viaFd, viaStdout, writer } = setup("win32", true);
    assert.equal(writer(1, BYTES), BYTES.length);
    assert.equal(viaStdout.length, 1);
    assert.equal(viaFd.length, 0);
  });

  it("keeps the synchronous fd write on Windows when stdout is not a console", () => {
    const { viaFd, viaStdout, writer } = setup("win32", false);
    writer(1, BYTES);
    assert.equal(viaFd.length, 1);
    assert.equal(viaStdout.length, 0);
  });

  it("keeps the synchronous fd write on other platforms", () => {
    const { viaFd, viaStdout, writer } = setup("linux", true);
    writer(1, BYTES);
    assert.equal(viaFd.length, 1);
    assert.equal(viaStdout.length, 0);
  });
});

describe("readNextBoundOrigin", () => {
  it("returns undefined when unset or blank and the trimmed origin when set", () => {
    const previous = readOriginEnv();
    try {
      writeOriginEnv(undefined);
      assert.equal(readNextBoundOrigin(), undefined);
      writeOriginEnv("   ");
      assert.equal(readNextBoundOrigin(), undefined);
      writeOriginEnv("  https://localhost:3000  ");
      assert.equal(readNextBoundOrigin(), "https://localhost:3000");
    } finally {
      writeOriginEnv(previous);
    }
  });
});

describe("readNextProcessStartTime", () => {
  it("returns undefined for missing, blank, and non-numeric values", () => {
    const previous = readStartEnv();
    try {
      writeStartEnv(undefined);
      assert.equal(readNextProcessStartTime(), undefined);
      writeStartEnv("   ");
      assert.equal(readNextProcessStartTime(), undefined);
      writeStartEnv("not-a-number");
      assert.equal(readNextProcessStartTime(), undefined);
      writeStartEnv("1700000000000");
      assert.equal(readNextProcessStartTime(), 1_700_000_000_000);
    } finally {
      writeStartEnv(previous);
    }
  });
});

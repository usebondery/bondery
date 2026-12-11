import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { BootReporter } from "@bondery/helpers/boot";
import {
  bootFinish,
  bootStep,
  bootStepDone,
  bootStepFail,
  installBootReporter,
} from "../lib/platform/boot/progress.js";

const CHECK_STEP = /✓ Test step/u;
const FAIL_STEP = /✗ Test step: Test error/u;
const LOCAL_URL = /URL: https:\/\/localhost:3000/u;
const ALREADY_INSTALLED = /Boot reporter already installed/u;

describe("boot progress singleton", () => {
  let output: string[];
  let fakeWriteSync: (fd: number, buffer: Uint8Array) => number;

  beforeEach(() => {
    output = [];
    fakeWriteSync = (_fd: number, buffer: Uint8Array) => {
      output.push(new TextDecoder().decode(buffer));
      return buffer.length;
    };
  });

  afterEach(() => {
    installBootReporter(null);
  });

  it("wraps reporter calls when installed", () => {
    const reporter = new BootReporter({ interactive: false, writeSync: fakeWriteSync });
    installBootReporter(reporter);
    bootStep("Test step");
    bootStepDone("Test step");
    const successLine = output.find((line) => line.includes("✓"));
    assert.ok(successLine);
    assert.match(successLine, CHECK_STEP);
  });

  it("is silent when no reporter installed", () => {
    bootStep("Test step");
    bootStepDone("Test step");
    assert.equal(output.length, 0);
  });

  it("handles fail step when installed", () => {
    const reporter = new BootReporter({ interactive: false, writeSync: fakeWriteSync });
    installBootReporter(reporter);
    bootStep("Test step");
    bootStepFail("Test step", new Error("Test error"));
    const failLine = output.find((line) => line.includes("✗"));
    assert.ok(failLine);
    assert.match(failLine, FAIL_STEP);
  });

  it("handles finish when installed", () => {
    const reporter = new BootReporter({ interactive: false, writeSync: fakeWriteSync });
    installBootReporter(reporter);
    bootFinish(["URL: https://localhost:3000"]);
    assert.match(output[0] ?? "", LOCAL_URL);
  });

  it("handles finish when no reporter installed", () => {
    bootFinish(["URL: https://localhost:3000"]);
    assert.equal(output.length, 0);
  });

  it("throws when installing reporter twice", () => {
    const reporter = new BootReporter({ interactive: false, writeSync: fakeWriteSync });
    installBootReporter(reporter);
    assert.throws(() => {
      installBootReporter(reporter);
    }, ALREADY_INSTALLED);
  });
});

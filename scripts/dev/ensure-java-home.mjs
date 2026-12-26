#!/usr/bin/env node
/**
 * If JAVA_HOME is missing, stale, or not JDK 17, pick a Microsoft JDK 17
 * or Android Studio JBR, then run the remaining args.
 * Gradle native builds fail before install when JAVA_HOME is wrong.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const JAVA_VERSION_RE = /JAVA_VERSION="(?<group1>\d+)/u;
const PATTERN_5B5C73225D_RE = /[\s"]/u;
const PATTERN_5C723F5C6E_RE = /\r?\n/u;

function main() {
  const isWindows = process.platform === "win32";
  const javaBin = isWindows ? "java.exe" : "java";
  const REQUIRED_JAVA_MAJOR = 17;

  function javaMajorVersion(home) {
    const releasePath = join(home, "release");
    if (!existsSync(releasePath)) {
      return null;
    }
    const match = readFileSync(releasePath, "utf8").match(JAVA_VERSION_RE);
    return match ? Number(match[1]) : null;
  }

  function javaHomeIsUsable(home) {
    if (!home || !existsSync(join(home, "bin", javaBin))) {
      return false;
    }
    return javaMajorVersion(home) === REQUIRED_JAVA_MAJOR;
  }

  function microsoftJdk17Homes() {
    const root = "C:\\Program Files\\Microsoft";
    if (!isWindows || !existsSync(root)) {
      return [];
    }
    return readdirSync(root)
      .filter((name) => name.startsWith("jdk-17"))
      .map((name) => join(root, name))
      .toSorted((a, b) => b.localeCompare(a));
  }

  function resolveJavaHome() {
    if (javaHomeIsUsable(process.env.JAVA_HOME)) {
      return process.env.JAVA_HOME;
    }
    const candidates = [
      ...microsoftJdk17Homes(),
      "C:\\Program Files\\Android\\Android Studio\\jbr",
      "C:\\Program Files\\Android\\Android Studio\\jre",
    ];
    return candidates.find((home) => javaHomeIsUsable(home)) ?? null;
  }

  function quoteArg(value) {
    if (!PATTERN_5B5C73225D_RE.test(value)) {
      return value;
    }
    return `"${value.replaceAll('"', '\\"')}"`;
  }

  function describeJava(home) {
    const probe = spawnSync(join(home, "bin", javaBin), ["-version"], {
      encoding: "utf8",
    });
    const text = `${probe.stderr ?? ""}${probe.stdout ?? ""}`;
    return text.split(PATTERN_5C723F5C6E_RE).find(Boolean) ?? `JDK ${javaMajorVersion(home)}`;
  }

  const previousHome = process.env.JAVA_HOME ?? "";
  const resolved = resolveJavaHome();
  if (!resolved) {
    console.error(
      "ensure-java-home: JAVA_HOME is missing or not JDK 17, and no JDK 17 or Android Studio JBR was found.",
    );
    process.exitCode = 1;
    return;
  }

  if (resolved !== previousHome) {
    const previousLabel = previousHome || "(unset)";
    console.warn(`ensure-java-home: JAVA_HOME=${previousLabel} is missing, stale, or not JDK 17.`);
    process.env.JAVA_HOME = resolved;
    const pathSep = isWindows ? ";" : ":";
    process.env.PATH = `${join(resolved, "bin")}${pathSep}${process.env.PATH ?? ""}`;
  }

  console.warn(`ensure-java-home: ${describeJava(resolved)} (${resolved})`);

  const args = process.argv.slice(2);
  if (args.length === 0) {
    return;
  }

  function runCommand() {
    if (!isWindows) {
      return spawn(args[0], args.slice(1), { env: process.env, stdio: "inherit" });
    }
    // The command is often a .cmd shim on Windows, which needs a shell. It comes from a
    // package.json script, and each part goes through quoteArg.
    // nosemgrep: javascript.lang.security.audit.spawn-shell-true.spawn-shell-true
    return spawn(args.map(quoteArg).join(" "), {
      env: process.env,
      shell: true,
      stdio: "inherit",
    });
  }

  const child = runCommand();
  child.on("exit", (code, signal) => {
    if (signal) {
      process.exitCode = 1;
      return;
    }
    process.exitCode = code ?? 1;
  });
}

main();

/**
 * Last-success cache for `check:changed`, so a later agent in the same checkout does not
 * re-run checks whose inputs have not changed.
 *
 * Biome still `--write`s files whose contents drifted from the last pass. Other checks skip when
 * their input fingerprint matches. The cache is `.temp/check-changed-cache.json` (gitignored).
 * A new merge base, `--no-cache`, or a Biome rule change invalidates it.
 */
import { createHash } from "node:crypto";
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const CACHE_PATH = join(ROOT, ".temp", "check-changed-cache.json");
const CACHE_VERSION = 1;
/** One run per checkout: concurrent dist rebuilds and cache writes are unsafe. */
const LOCK_PATH = join(ROOT, ".temp", "check-changed.lock");
const LOCK_WAIT_MS = 10 * 60_000;

function lockHolderAlive() {
  try {
    const { pid } = JSON.parse(readFileSync(LOCK_PATH, "utf8"));
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

async function acquireRunLock() {
  mkdirSync(join(ROOT, ".temp"), { recursive: true });
  const started = Date.now();
  let announced = false;
  for (;;) {
    try {
      const fd = openSync(LOCK_PATH, "wx");
      writeSync(fd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
      closeSync(fd);
      process.on("exit", () => releaseRunLock());
      return;
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw error;
      }
    }
    if (!lockHolderAlive()) {
      releaseRunLock(true);
      continue;
    }
    if (Date.now() - started > LOCK_WAIT_MS) {
      throw new Error(`check:changed: another run still holds ${LOCK_PATH} after 10 minutes`);
    }
    if (!announced) {
      console.log("check:changed: another run is in progress in this checkout, waiting for it");
      announced = true;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 2000);
    });
  }
}

function releaseRunLock(force = false) {
  try {
    if (!force) {
      const { pid } = JSON.parse(readFileSync(LOCK_PATH, "utf8"));
      if (pid !== process.pid) {
        return;
      }
    }
    unlinkSync(LOCK_PATH);
  } catch {
    // Already gone.
  }
}

function hashBuffer(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function hashPath(path) {
  try {
    return hashBuffer(readFileSync(path));
  } catch {
    return "";
  }
}

/** Empty cache for this merge base. */
function emptyCache(mergeBase) {
  return { biomeHashes: {}, checks: {}, mergeBase, version: CACHE_VERSION };
}

/** Files that, alone, would include this check in the plan. */
function checkInputFiles(check, files) {
  return files.filter((file) => check.when([file]));
}

/** Stable digest of the input paths and their contents. */
function checkFingerprint(inputFiles, hashes) {
  const digest = createHash("sha256");
  for (const file of [...inputFiles].sort((left, right) => left.localeCompare(right))) {
    digest.update(file);
    digest.update("\0");
    digest.update(hashes[file] ?? "");
    digest.update("\0");
  }
  return digest.digest("hex");
}

function shouldSkipCheck(cache, checkName, fingerprint) {
  return cache.checks[checkName]?.fingerprint === fingerprint;
}

/** Biome `--write` targets: files whose contents drifted, or every file after a rule change. */
function biomeWriteTargets(biomeFiles, hashes, cachedHashes, forceAll) {
  if (forceAll) {
    return biomeFiles;
  }
  return biomeFiles.filter((file) => cachedHashes[file] !== hashes[file]);
}

function hashFiles(root, files) {
  const hashes = {};
  for (const file of files) {
    hashes[file] = hashPath(join(root, file));
  }
  return hashes;
}

function loadCache(mergeBase, path = CACHE_PATH) {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    if (parsed.version !== CACHE_VERSION || parsed.mergeBase !== mergeBase) {
      return emptyCache(mergeBase);
    }
    const biomeHashes =
      parsed.biomeHashes !== null &&
      typeof parsed.biomeHashes === "object" &&
      !Array.isArray(parsed.biomeHashes)
        ? parsed.biomeHashes
        : {};
    const checks =
      parsed.checks !== null && typeof parsed.checks === "object" && !Array.isArray(parsed.checks)
        ? parsed.checks
        : {};
    return { biomeHashes, checks, mergeBase, version: CACHE_VERSION };
  } catch {
    return emptyCache(mergeBase);
  }
}

function saveCache(cache, path = CACHE_PATH) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(cache)}\n`);
}

/**
 * Split the plan into checks that must run and checks whose inputs have not changed.
 * `isBiomeFile` / `isBiomeRuleFile` come from `check-changed.mjs` so the matchers stay one copy.
 */
function planRunnableChecks(options) {
  const { cache, files, hashes, isBiomeFile, isBiomeRuleFile, plan } = options;
  const forceBiomeAll = files.some(isBiomeRuleFile);
  const biomeFiles = files.filter(isBiomeFile);
  const biomeTargets = biomeWriteTargets(biomeFiles, hashes, cache.biomeHashes, forceBiomeAll);
  const runnable = [];
  const skipped = [];
  for (const check of plan) {
    if (check.name === "biome") {
      if (biomeTargets.length === 0 && !forceBiomeAll) {
        skipped.push(check);
      } else {
        runnable.push(check);
      }
      continue;
    }
    const fingerprint = checkFingerprint(checkInputFiles(check, files), hashes);
    if (shouldSkipCheck(cache, check.name, fingerprint)) {
      skipped.push(check);
    } else {
      runnable.push(check);
    }
  }
  return { biomeFiles, biomeTargets, runnable, skipped };
}

/** Keep fingerprints for checks that passed. Drop a check that failed so the next run retries it. */
function recordPassingChecks(cache, results, files, hashes, biomeFiles) {
  const next = {
    biomeHashes: { ...cache.biomeHashes },
    checks: { ...cache.checks },
    mergeBase: cache.mergeBase,
    version: cache.version,
  };
  for (const result of results) {
    const { name } = result.check;
    if (result.code !== 0) {
      next.checks = Object.fromEntries(Object.entries(next.checks).filter(([key]) => key !== name));
      continue;
    }
    if (name === "biome") {
      for (const file of biomeFiles) {
        if (hashes[file]) {
          next.biomeHashes[file] = hashes[file];
        }
      }
      continue;
    }
    next.checks[name] = {
      fingerprint: checkFingerprint(checkInputFiles(result.check, files), hashes),
    };
  }
  return next;
}

export {
  acquireRunLock,
  biomeWriteTargets,
  CACHE_PATH,
  CACHE_VERSION,
  checkFingerprint,
  checkInputFiles,
  emptyCache,
  hashFiles,
  loadCache,
  planRunnableChecks,
  recordPassingChecks,
  releaseRunLock,
  saveCache,
  shouldSkipCheck,
};

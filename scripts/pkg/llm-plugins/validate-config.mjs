import { openAiAuthProblems } from "./openai-auth.mjs";

/** OpenAI's submission checker rejects a plugin description longer than this. */
const MAX_PLUGIN_DESCRIPTION = 1024;

const PATTERN_5E5B412D5A5D_RE = /^[A-Z]{2}$/u;
const PRICE_PRICING_TRIAL_CHECKOUT_RE = /\b(?<group1>price|pricing|trial|checkout)\b/iu;
const SKILLS_Z0_SKILL_MD_RE = /^\.\/skills\/[a-z0-9-]+\/SKILL\.md$/u;
const PATTERN_5E5B5E5C7340_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

/** Shape rules for `llm-plugins/src/plugin.config.json`. */

function requireString(value, label, max) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} must be a non-empty string.`);
  }
  if (max !== undefined && value.length > max) {
    throw new Error(`${label} is ${value.length} characters. The limit is ${max}.`);
  }
}

function requireList(items, label, maxItems, maxLength) {
  if (!Array.isArray(items) || items.length === 0 || items.length > maxItems) {
    throw new Error(`${label} must hold 1 to ${maxItems} items.`);
  }
  for (const item of items) {
    requireString(item, label, maxLength);
  }
}

function validateOpenAiAuth(openai) {
  const problems = openAiAuthProblems(openai.auth);
  if (problems.length > 0) {
    const lines = problems.map((item) => `  - ${item}`);
    throw new Error(`hosts.openai.auth is invalid:\n${lines.join("\n")}`);
  }
}

function validatePublication(openai) {
  const countries = openai.publication?.countries;
  const publicationKeys = Object.keys(openai.publication ?? {});
  const countriesOk = Array.isArray(countries);
  const publicationOk = publicationKeys.length === 1 && publicationKeys[0] === "countries";
  if (!countriesOk || !publicationOk) {
    throw new Error("publication.countries must be an array. Use [] for no country limit.");
  }
  for (const code of countries) {
    if (!PATTERN_5E5B412D5A5D_RE.test(code)) {
      throw new Error("publication.countries must use uppercase country codes.");
    }
  }
}

function validateCopy(openai) {
  requireString(openai.shortDescription, "shortDescription", 30);
  requireString(openai.longDescription, "longDescription", 4000);
  requireString(openai.review?.commerce_description, "commerce_description");
  requireList(openai.capabilities, "capabilities", 20, 120);
  if (PRICE_PRICING_TRIAL_CHECKOUT_RE.test(openai.longDescription)) {
    throw new Error("longDescription must not mention price, trial, or checkout.");
  }
  if (!Array.isArray(openai.defaultPrompt) || openai.defaultPrompt.length !== 3) {
    throw new Error("defaultPrompt must hold 3 strings.");
  }
  for (const prompt of openai.defaultPrompt) {
    requireString(prompt, "defaultPrompt", 128);
    if (prompt.includes("@")) {
      throw new Error("defaultPrompt must not contain an @mention.");
    }
  }
  requireString(openai.onboardingSkill, "onboardingSkill");
  if (!SKILLS_Z0_SKILL_MD_RE.test(openai.onboardingSkill)) {
    throw new Error("onboardingSkill must be ./skills/<name>/SKILL.md.");
  }
}

function validateDemoUrl(value) {
  if (value === undefined || value === "") {
    return;
  }
  if (typeof value !== "string" || !URL.canParse(value) || new URL(value).protocol !== "https:") {
    throw new Error("review.demo_recording_url must be empty or an https URL.");
  }
}

function validateReview(openai) {
  if (JSON.stringify(openai).includes("Claude") || openai.review?.commerce !== false) {
    throw new Error("Omit Claude from the OpenAI host and set review.commerce to false.");
  }
  validateDemoUrl(openai.review?.demo_recording_url);
  const positive = openai.review?.test_cases?.positive;
  const negative = openai.review?.test_cases?.negative;
  if (!Array.isArray(positive) || positive.length !== 5) {
    throw new Error("Review needs 5 positive cases and 3 negative cases.");
  }
  if (!Array.isArray(negative) || negative.length !== 3) {
    throw new Error("Review needs 5 positive cases and 3 negative cases.");
  }
  for (const item of positive) {
    for (const key of ["description", "prompt", "tools_triggered", "expected_behavior"]) {
      requireString(item?.[key], `positive.${key}`);
    }
  }
  for (const item of negative) {
    requireString(item?.description, "negative.description");
    requireString(item?.prompt, "negative.prompt");
  }
}

export function validateConfig(config) {
  if (!config || typeof config !== "object" || Object.hasOwn(config, "version")) {
    throw new Error("plugin.config.json must not set version.");
  }
  const claude = config.hosts?.claude;
  const openai = config.hosts?.openai;
  if (claude?.mcpType !== "http" || openai?.mcpType !== "streamable-http") {
    throw new Error("MCP types must be http and streamable-http.");
  }
  requireString(config.description, "description", MAX_PLUGIN_DESCRIPTION);
  requireString(config.author?.email, "author.email", 320);
  if (!PATTERN_5E5B5E5C7340_RE.test(config.author.email)) {
    throw new Error("author.email must be an email address.");
  }
  validateCopy(openai);
  validateOpenAiAuth(openai);
  validatePublication(openai);
  validateReview(openai);
}

export function requireVersion(version) {
  if (typeof version !== "string" || version.trim() === "") {
    throw new Error("Version is missing.");
  }
}

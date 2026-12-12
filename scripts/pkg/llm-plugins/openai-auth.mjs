/**
 * The OpenAI OAuth block for the MCP server entry, and the rules it must meet.
 *
 * The source config and the generated `mcp.json` hold the same block. The builder validates the
 * source. `check:llm-plugins` validates the generated file. Both call `openAiAuthProblems`.
 */

/** Keys the OpenAI plugin schema accepts for an OAuth server, in the order the docs list them. */
const OPENAI_AUTH_KEYS = [
  "type",
  "client",
  "authorizationUrl",
  "tokenUrl",
  "authorizationServerBase",
  "resource",
  "oidcEnabled",
  "oidcConfigurationUrl",
  "oidcUserinfoEndpoint",
  "oidcScopesSupported",
  "baseScopes",
  "defaultScopes",
];

const URL_KEYS = [
  "authorizationUrl",
  "tokenUrl",
  "authorizationServerBase",
  "resource",
  "oidcConfigurationUrl",
  "oidcUserinfoEndpoint",
];

const SCOPE_LIST_KEYS = ["oidcScopesSupported", "baseScopes", "defaultScopes"];

/** `/mcp` rejects a token without this scope, so every request must ask for it. */
const REQUIRED_BASE_SCOPE = "mcp:read";

function urlProblem(key, value) {
  if (typeof value !== "string" || value.trim() === "") {
    return `auth.${key} must be a non-empty https URL.`;
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return `auth.${key} is not a URL (got ${JSON.stringify(value)}).`;
  }
  if (parsed.protocol !== "https:") {
    return `auth.${key} must use https:// (got ${JSON.stringify(value)}).`;
  }
  if (parsed.username !== "" || parsed.password !== "") {
    return `auth.${key} must not carry credentials.`;
  }
  if (parsed.hash !== "" || value.includes("#")) {
    return `auth.${key} must not carry a fragment.`;
  }
  return null;
}

function scopeListProblem(key, value) {
  const valid =
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === "string" && item.trim() !== "");
  return valid ? null : `auth.${key} must be a non-empty list of non-empty strings.`;
}

/**
 * Every rule violation in an OpenAI OAuth block, as plain sentences. An empty list means the
 * block is valid.
 *
 * @param {unknown} auth
 * @returns {string[]}
 */
function openAiAuthProblems(auth) {
  if (!auth || typeof auth !== "object" || Array.isArray(auth)) {
    return ["auth must be an object."];
  }
  const problems = [];
  const client = auth.client && typeof auth.client === "object" ? auth.client : {};
  if (auth.type !== "oauth") {
    problems.push('auth.type must be "oauth".');
  }
  if (client.mode !== "cimd") {
    problems.push('auth.client.mode must be "cimd".');
  }
  if ("clientId" in client || "clientSecret" in client || "clientId" in auth) {
    problems.push("auth must not set clientId.");
  }
  if ("clientSecret" in client || "clientSecret" in auth) {
    problems.push("auth must not set clientSecret.");
  }
  for (const key of Object.keys(auth)) {
    if (!OPENAI_AUTH_KEYS.includes(key) && key !== "clientId" && key !== "clientSecret") {
      problems.push(`auth.${key} is not a key the OpenAI plugin schema accepts.`);
    }
  }
  for (const key of URL_KEYS) {
    const problem = urlProblem(key, auth[key]);
    if (problem) {
      problems.push(problem);
    }
  }
  if (typeof auth.oidcEnabled !== "boolean") {
    problems.push("auth.oidcEnabled must be a boolean.");
  }
  for (const key of SCOPE_LIST_KEYS) {
    const problem = scopeListProblem(key, auth[key]);
    if (problem) {
      problems.push(problem);
    }
  }
  if (Array.isArray(auth.baseScopes) && !auth.baseScopes.includes(REQUIRED_BASE_SCOPE)) {
    problems.push(`auth.baseScopes must include ${REQUIRED_BASE_SCOPE}.`);
  }
  return problems;
}

/**
 * The block as written to `mcp.json`: the known keys only, so the file never carries a key the
 * config holds by accident.
 *
 * @param {Record<string, unknown>} auth
 */
function pickOpenAiAuth(auth) {
  const picked = {};
  for (const key of OPENAI_AUTH_KEYS) {
    if (auth[key] !== undefined) {
      picked[key] = key === "client" ? { mode: auth.client.mode } : auth[key];
    }
  }
  return picked;
}

export { OPENAI_AUTH_KEYS, openAiAuthProblems, pickOpenAiAuth };

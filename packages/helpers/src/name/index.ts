export {
  COMMON_BRAND_NAME_TOKEN_SET,
  COMMON_BRAND_NAME_TOKENS,
} from "#name/common-brand-name-tokens.js";
export {
  COMMON_PERSON_NAME_TOKEN_SET,
  COMMON_PERSON_NAME_TOKENS,
} from "#name/common-person-name-tokens.js";
export type { ExampleName } from "#name/example-names.js";
export { getRandomExampleName } from "#name/example-names.js";
export type { DirectoryNameInput, RepairedDirectoryName } from "#name/name-utils.js";
export {
  cleanPersonName,
  extractNameParts,
  normalizeNameCase,
  parseFullName,
  repairDirectoryName,
  stripEmojis,
  stripNameParentheticals,
  stripNameTitles,
} from "#name/name-utils.js";

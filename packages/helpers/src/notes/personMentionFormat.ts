/** URL scheme used by the mobile markdown editor for person mentions. */
const BP_PERSON_URL_PREFIX = "bp://person/";

const PERSON_TOKEN_START = "[[bp:person:";
const PERSON_TOKEN_END = "]]";
const PERSON_LINK_MIDDLE = `](${BP_PERSON_URL_PREFIX}`;

/** A mention in the text: its person ID and the range it covers. */
interface PersonMention {
  end: number;
  id: string;
  start: number;
}

/**
 * Finds every `[[bp:person:<id>]]`. Each search continues after the last one, so the time grows
 * with the length of the text, also when many tokens are open and none is closed.
 */
function findPersonTokens(markdown: string): PersonMention[] {
  const mentions: PersonMention[] = [];
  let start = markdown.indexOf(PERSON_TOKEN_START);
  while (start !== -1) {
    const idStart = start + PERSON_TOKEN_START.length;
    const idEnd = markdown.indexOf("]", idStart);
    if (idEnd === -1) {
      break;
    }
    let next = idEnd;
    if (idEnd > idStart && markdown.startsWith(PERSON_TOKEN_END, idEnd)) {
      next = idEnd + PERSON_TOKEN_END.length;
      mentions.push({ end: next, id: markdown.slice(idStart, idEnd), start });
    }
    start = markdown.indexOf(PERSON_TOKEN_START, next);
  }
  return mentions;
}

/**
 * Finds every `[<text>](bp://person/<id>)`. It looks for the fixed middle part first. The text
 * starts at the first `[` after the previous `]`, because the text itself cannot hold a `]`.
 */
function findPersonLinks(markdown: string): PersonMention[] {
  const mentions: PersonMention[] = [];
  let position = 0;
  let middle = markdown.indexOf(PERSON_LINK_MIDDLE);
  while (middle !== -1) {
    const before = markdown.slice(position, middle);
    const textFrom = before.lastIndexOf("]") + 1;
    const open = before.indexOf("[", textFrom);
    position = middle + PERSON_LINK_MIDDLE.length;
    // The text and the ID need at least one character each.
    if (open !== -1 && open < before.length - 1 && markdown.charAt(position) !== ")") {
      const idEnd = markdown.indexOf(")", position);
      if (idEnd === -1) {
        break;
      }
      mentions.push({
        end: idEnd + 1,
        id: markdown.slice(position, idEnd),
        start: middle - before.length + open,
      });
      position = idEnd + 1;
    }
    middle = markdown.indexOf(PERSON_LINK_MIDDLE, position);
  }
  return mentions;
}

function replaceMentions(
  markdown: string,
  mentions: PersonMention[],
  render: (id: string) => string,
): string {
  let result = "";
  let position = 0;
  for (const mention of mentions) {
    result += markdown.slice(position, mention.start) + render(mention.id);
    position = mention.end;
  }
  return result + markdown.slice(position);
}

/** Unique person IDs referenced by wire tokens or editor markdown links. */
function extractPersonMentionIds(markdown: string): string[] {
  const mentions = [...findPersonTokens(markdown), ...findPersonLinks(markdown)];
  return [...new Set(mentions.map((mention) => mention.id))];
}

/**
 * Converts Bondery wire-format person tokens to mobile-editor markdown links.
 *
 * `[[bp:person:UUID]]` → `[@Name](bp://person/UUID)`
 */
function expandPersonMentionsForEditor(
  markdown: string,
  getName: (id: string) => string | undefined,
): string {
  return replaceMentions(markdown, findPersonTokens(markdown), (id) => {
    const name = getName(id)?.trim();
    const displayText = name ? `@${name}` : "@";
    return `[${displayText}](${BP_PERSON_URL_PREFIX}${id})`;
  });
}

/**
 * Converts mobile-editor person mention links back to Bondery wire-format tokens.
 *
 * `[@Name](bp://person/UUID)` → `[[bp:person:UUID]]`
 */
function collapsePersonMentionsFromEditor(markdown: string): string {
  return replaceMentions(
    markdown,
    findPersonLinks(markdown),
    (id) => `${PERSON_TOKEN_START}${id}${PERSON_TOKEN_END}`,
  );
}

/**
 * Builds the display text and URL for inserting a person mention in the mobile editor.
 */
function formatPersonMentionLink(
  displayName: string,
  contactId: string,
): {
  displayText: string;
  url: string;
} {
  const trimmed = displayName.trim();
  const displayText = trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
  return {
    displayText,
    url: `${BP_PERSON_URL_PREFIX}${contactId}`,
  };
}

/**
 * Parses a person mention URL from the mobile editor. Returns null if not a person link.
 */
function parsePersonMentionUrl(url: string): string | null {
  if (!url.startsWith(BP_PERSON_URL_PREFIX)) {
    return null;
  }
  const id = url.slice(BP_PERSON_URL_PREFIX.length).trim();
  return id.length > 0 ? id : null;
}

export {
  BP_PERSON_URL_PREFIX,
  collapsePersonMentionsFromEditor,
  expandPersonMentionsForEditor,
  extractPersonMentionIds,
  formatPersonMentionLink,
  parsePersonMentionUrl,
};

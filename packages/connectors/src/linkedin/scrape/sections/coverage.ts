/**
 * Which side of a DOM-versus-Voyager merge a field came from. These feed the debug dump's
 * coverage table only. They do not change any value.
 */

type Side = "dom" | "voyager" | "none";

/** The DOM wins when it has a value. Identity fields merge this way. */
function keptPreferDom(dom?: string, voyager?: string): Side {
  if (dom) {
    return "dom";
  }
  return voyager ? "voyager" : "none";
}

/** The longer text wins. Bio merges this way. */
function keptLongerText(dom?: string, voyager?: string): Side {
  if (voyager && dom) {
    return voyager.length >= dom.length ? "voyager" : "dom";
  }
  return keptPreferDom(dom, voyager);
}

/** Voyager wins when it returned any entry. Work history and education merge this way. */
function keptPreferVoyager(voyagerCount: number, domCount: number): Side {
  if (voyagerCount > 0) {
    return "voyager";
  }
  return domCount > 0 ? "dom" : "none";
}

function setFlag(value: string | undefined): "set" | "" {
  return value ? "set" : "";
}

export type { Side };
export { keptLongerText, keptPreferDom, keptPreferVoyager, setFlag };

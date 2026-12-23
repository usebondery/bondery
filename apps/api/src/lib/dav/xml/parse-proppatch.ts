import { DAV_NS, type QName } from "./names.js";
import { assertBodySize, parseXmlTree } from "./tree.js";
import { childrenNamed, invalidRequest, namesOfChildren } from "./tree-helpers.js";

/**
 * Reads the property names a PROPPATCH asks to set or remove. The address book keeps every
 * property read-only, so the route needs only the names, to answer 403 for each one.
 *
 * @throws DavXmlError when the body is refused or is not a `propertyupdate` that names a property.
 */
export function parseProppatch(body: string): QName[] {
  assertBodySize(body);
  const root = parseXmlTree(body);
  if (root.ns !== DAV_NS || root.name !== "propertyupdate") {
    throw invalidRequest("The body is not a DAV:propertyupdate document.");
  }

  const instructions = [
    ...childrenNamed(root, DAV_NS, "set"),
    ...childrenNamed(root, DAV_NS, "remove"),
  ];
  const props = instructions.flatMap((instruction) =>
    childrenNamed(instruction, DAV_NS, "prop").flatMap(namesOfChildren),
  );
  if (props.length === 0) {
    throw invalidRequest("A propertyupdate names at least one property.");
  }
  return props;
}

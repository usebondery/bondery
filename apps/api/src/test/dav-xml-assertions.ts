/** Reads a 207 Multi-Status body into plain objects, so CardDAV route tests assert on values. */
import { DAV_NS } from "../lib/dav/xml/index.js";
import { parseXmlTree } from "../lib/dav/xml/tree.js";
import type { XmlNode } from "../lib/dav/xml/types.js";

const STATUS_CODE_PATTERN = /\s(?<group1>\d{3})\s/u;

interface ReadPropstat {
  /** Property elements by local name. */
  props: Record<string, XmlNode>;
  status: number;
}

interface ReadResponse {
  href: string;
  propstats: ReadPropstat[];
  /** Status of a bare `status` element, for example 404 for a missing multiget href. */
  status: number | null;
}

function statusOf(text: string): number {
  const code = STATUS_CODE_PATTERN.exec(text)?.[1];
  if (!code) {
    throw new Error(`Cannot read the status line: ${text}`);
  }
  return Number(code);
}

function childNamed(node: XmlNode, name: string): XmlNode | undefined {
  return node.children.find((child) => child.ns === DAV_NS && child.name === name);
}

function readMultistatus(body: string): ReadResponse[] {
  const root = parseXmlTree(body);
  if (root.ns !== DAV_NS || root.name !== "multistatus") {
    throw new Error(`Not a multistatus: ${root.name}`);
  }
  return root.children
    .filter((child) => child.name === "response")
    .map((response) => {
      const statusNode = childNamed(response, "status");
      return {
        href: childNamed(response, "href")?.text ?? "",
        propstats: response.children
          .filter((child) => child.name === "propstat")
          .map((propstat) => ({
            props: Object.fromEntries(
              (childNamed(propstat, "prop")?.children ?? []).map((prop) => [prop.name, prop]),
            ),
            status: statusOf(childNamed(propstat, "status")?.text ?? ""),
          })),
        status: statusNode ? statusOf(statusNode.text) : null,
      };
    });
}

/** The first propstat with this status, or an empty one. */
function propsWithStatus(response: ReadResponse, status: number): Record<string, XmlNode> {
  return response.propstats.find((propstat) => propstat.status === status)?.props ?? {};
}

/** Local names of the element children, for `resourcetype` and the report list. */
function childNames(node: XmlNode | undefined): string[] {
  return node?.children.map((child) => child.name) ?? [];
}

export type { ReadPropstat, ReadResponse };
export { childNames, propsWithStatus, readMultistatus };

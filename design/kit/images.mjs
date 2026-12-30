import { copyFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const FLOWS_DIR = new URL("../flows/", import.meta.url);
const IMAGE_SOURCE = /wf-image:(?<path>[\w./-]+)/gu;
const FONT_IMPORT = /@import url\("(?<url>https:\/\/fonts\.googleapis\.com[^"]+)"\);/u;
const FONT_FACE = /\/\* (?<subset>[\w-]+) \*\/\s*(?<face>@font-face \{[^}]+\})/gu;
const FONT_FILE = /url\((?<url>https:[^)]+)\)/u;
const SUBSETS = new Set(["latin", "latin-ext"]);
/** Google sends the small `woff2` files only to a browser that it knows. */
const BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";

async function fetchOk(url) {
  const response = await fetch(url, { headers: { "User-Agent": BROWSER } });
  if (!response.ok) {
    throw new Error(`${url} -> HTTP ${response.status}`);
  }
  return response;
}

async function inlineFace(face) {
  const { url } = FONT_FILE.exec(face).groups;
  const bytes = Buffer.from(await (await fetchOk(url)).arrayBuffer());
  return face.replace(url, `data:font/woff2;base64,${bytes.toString("base64")}`);
}

/** Orca blocks the font server for a page with local images, so such a page carries its font. */
async function inlineFont(html) {
  const match = FONT_IMPORT.exec(html);
  const css = await (await fetchOk(match.groups.url)).text();
  const faces = [...css.matchAll(FONT_FACE)].filter(({ groups }) => SUBSETS.has(groups.subset));
  const inlined = await Promise.all(faces.map(({ groups }) => inlineFace(groups.face)));
  return html.replace(match[0], () => inlined.join("\n"));
}

/** The images of a page, as paths in `design/flows/`. */
export function listImages(html) {
  return [...new Set([...html.matchAll(IMAGE_SOURCE)].map(({ groups }) => groups.path))];
}

/** Copies the images of a page beside it. `prefix` keeps the files of an earlier run. */
export async function placeImages(html, outputDir, prefix) {
  const images = listImages(html);
  if (images.length === 0) {
    return html;
  }
  for (const path of images) {
    copyFileSync(
      fileURLToPath(new URL(path, FLOWS_DIR)),
      join(outputDir, `${prefix}-${basename(path)}`),
    );
  }
  const page = html.replace(IMAGE_SOURCE, (_source, path) => `${prefix}-${basename(path)}`);
  return await inlineFont(page);
}

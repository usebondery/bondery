import { isApiErrorCode } from "@bondery/schemas/errors";
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};
import { isUnpublishedChangelogSlug } from "@/lib/changelog";
import { findFolderByPath } from "@/lib/docs-folders";
import { formatText } from "@/lib/i18n/message";
import { getFilteredPageTree, source } from "@/lib/source";

const API_ERRORS_SEGMENTS = ["api", "errors"];

/** Last segment of every docs image URL. It names the file type, so the URL ends in `.webp`. */
export const DOCS_OG_IMAGE_FILE = "image.webp";

/**
 * Docs image URL of a docs page or folder. The images are a route handler, not an
 * `opengraph-image` file: Next.js rejects a metadata file below the optional catch-all
 * `docs/[[...slug]]` ("catch all segment must be the last segment"), so each docs page names its
 * image in its own metadata.
 */
export function getDocsOgImageUrl(slug: string[]): string {
  return `/og/docs/${[...slug, DOCS_OG_IMAGE_FILE].join("/")}`;
}

/**
 * Title on the OG card of a docs URL, or undefined when the URL is not a docs page.
 *
 * An API error page is titled by its code (the file title is the bare code), so its card says
 * what the page is. A folder with no page of its own takes the folder name, as its page does.
 */
export function getDocsOgTitle(slug: string[]): string | undefined {
  if (isUnpublishedChangelogSlug(slug)) {
    return undefined;
  }

  const page = source.getPage(slug);
  if (page) {
    const [first, second, code] = slug;
    const isErrorPage =
      slug.length === API_ERRORS_SEGMENTS.length + 1 &&
      first === API_ERRORS_SEGMENTS[0] &&
      second === API_ERRORS_SEGMENTS[1] &&
      code !== undefined &&
      isApiErrorCode(code);
    return isErrorPage
      ? formatText(docs.Og.ApiErrorTitle, { code })
      : (page.data.title ?? docs.Og.DefaultTitle);
  }

  const folder = findFolderByPath(getFilteredPageTree().children, `/docs/${slug.join("/")}`);
  return typeof folder?.name === "string" ? folder.name : undefined;
}

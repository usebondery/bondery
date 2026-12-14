import { isUnpublishedChangelogSlug } from "@/lib/changelog";
import { listFolderSlugs } from "@/lib/docs-folders";
import { getFilteredPageTree, source } from "@/lib/source";

/**
 * Every docs URL the site prerenders: each published page, plus each folder that has no page of
 * its own. The docs page and its `opengraph-image` file share this list, so every page has an image.
 */
export function listDocsStaticParams(): { slug?: string[] }[] {
  const pageParams = source
    .generateParams()
    .filter((param) => !isUnpublishedChangelogSlug(param.slug));
  const known = new Set(pageParams.map((param) => (param.slug ?? []).join("/")));
  const folderParams = listFolderSlugs(getFilteredPageTree().children, known).map((slug) => ({
    slug,
  }));
  return [...pageParams, ...folderParams];
}

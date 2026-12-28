import { compareVersions } from "@bondery/helpers/version";
import type { TOCItemType } from "fumadocs-core/toc";
import { changelogVersionHeadingId } from "@/lib/changelog-github";
import { type Page, source } from "@/lib/source";

const CHANGELOG_INDEX_SLUGS = ["changelog"] as const;
const UNRELEASED_SLUGS = ["changelog", "unreleased"] as const;

function isChangelogReleasePage(page: Page): boolean {
  const [section, version] = page.slugs;
  return (
    section === "changelog" &&
    page.slugs.length === 2 &&
    version !== undefined &&
    version !== "unreleased" &&
    page.data.hidden !== true
  );
}

function isUnpublishedChangelogSlug(slug: string[] | undefined): boolean {
  return (
    slug?.length === UNRELEASED_SLUGS.length &&
    slug[0] === UNRELEASED_SLUGS[0] &&
    slug[1] === UNRELEASED_SLUGS[1]
  );
}

function isChangelogIndexSlug(slug: string[] | undefined): boolean {
  return slug?.length === CHANGELOG_INDEX_SLUGS.length && slug[0] === CHANGELOG_INDEX_SLUGS[0];
}

function getChangelogFeedPages() {
  const releases = source
    .getPages()
    .filter(isChangelogReleasePage)
    .toSorted((a, b) => compareVersions(b.slugs[1] ?? "", a.slugs[1] ?? ""));

  return { releases };
}

async function releaseHeadingLabel(page: Page): Promise<string> {
  const [, version] = page.slugs;
  const { toc } = await page.data.load();
  const heading = toc.find((item) => item.depth === 2);
  if (heading && typeof heading.title === "string") {
    return heading.title;
  }
  return version ? `[${version}]` : "Changelog";
}

async function getChangelogIndexToc(): Promise<TOCItemType[]> {
  const items = await Promise.all(
    getChangelogFeedPages().releases.map(async (page) => {
      const [, version] = page.slugs;
      return version
        ? [
            {
              depth: 2,
              title: await releaseHeadingLabel(page),
              url: `#${changelogVersionHeadingId(version)}`,
            },
          ]
        : [];
    }),
  );

  return items.flat();
}

export {
  CHANGELOG_INDEX_SLUGS,
  getChangelogFeedPages,
  getChangelogIndexToc,
  isChangelogIndexSlug,
  isUnpublishedChangelogSlug,
  releaseHeadingLabel,
  UNRELEASED_SLUGS,
};

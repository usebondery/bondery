import { SOCIAL_LINKS } from "@bondery/helpers";
import { ExternalLink } from "@bondery/mantine-next";
import common from "@bondery/translations/locales/en/common.json" with { type: "json" };
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};
import Link from "next/link";
import { getChangelogFeedPages, releaseHeadingLabel } from "@/lib/changelog";
import { changelogGithubReleaseUrl, changelogVersionHeadingId } from "@/lib/changelog-github";
import { formatMessage } from "@/lib/i18n/message";

export async function ChangelogIndex() {
  const releases = await Promise.all(
    getChangelogFeedPages().releases.map(async (entry) => ({
      entry,
      heading: await releaseHeadingLabel(entry),
    })),
  );

  return (
    <>
      {releases.map(({ entry, heading }) => {
        const [, version] = entry.slugs;
        if (!version) {
          return null;
        }
        const githubUrl = changelogGithubReleaseUrl(version);

        return (
          <section key={entry.url}>
            <h2 id={changelogVersionHeadingId(version)}>{heading}</h2>
            <ul>
              <li>
                <Link href={`/docs/changelog/${version}`}>{docs.Changelog.Changelog}</Link>
              </li>
              {githubUrl ? (
                <li>
                  <ExternalLink
                    href={githubUrl}
                    newTabLabel={common.a11y.opensInNewTab}
                    showFavicon={false}
                  >
                    {docs.Changelog.GitHubRelease}
                  </ExternalLink>
                </li>
              ) : null}
            </ul>
          </section>
        );
      })}
      <p>
        {formatMessage(docs.Changelog.EarlierVersions, {
          link: (
            <ExternalLink
              href={`${SOCIAL_LINKS.github}/releases`}
              newTabLabel={common.a11y.opensInNewTab}
              showFavicon={false}
            >
              {docs.Changelog.GitHubReleases}
            </ExternalLink>
          ),
        })}
      </p>
    </>
  );
}

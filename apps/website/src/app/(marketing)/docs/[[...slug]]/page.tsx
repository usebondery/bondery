import { findNeighbour } from "fumadocs-core/page-tree";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { OpenAPIPage } from "@/components/api-page";
import { DocsFolderIndex } from "@/components/docs/DocsFolderIndex";
import { DocsPage } from "@/components/docs/DocsPage";
import type { DocsTocItem } from "@/components/docs/PageToc";
import { getMDXComponents } from "@/components/mdx";
import { RichAnchor } from "@/components/RichAnchor";
import {
  getChangelogIndexToc,
  isChangelogIndexSlug,
  isUnpublishedChangelogSlug,
} from "@/lib/changelog";
import { findFolderByPath, folderDescription } from "@/lib/docs-folders";
import { resolveDocsHref } from "@/lib/docs-href";
import { getDocsLastUpdated } from "@/lib/docs-last-updated";
import { getDocsOgImageUrl } from "@/lib/docs-og-image";
import { listDocsStaticParams } from "@/lib/docs-static-params";
import { filterPageTreeForPathname } from "@/lib/docs-tree";
import { getDocsGithubUrl, getDocsPageUrl, getPageMarkdownUrl } from "@/lib/get-llm-text";
import { openapi } from "@/lib/openapi";
import { getFilteredPageTree, source } from "@/lib/source";

const HASH_PREFIX_RE = /^#/u;
type PageProps = {
  params: Promise<{ slug?: string[] }>;
};

type TocEntry = {
  depth: number;
  title: ReactNode;
  url: string;
};

function textFromNode(node: ReactNode): string {
  const parts: string[] = [];
  const pending: ReactNode[] = [node];

  while (pending.length > 0) {
    const current = pending.pop();
    if (typeof current === "string" || typeof current === "number") {
      parts.push(String(current));
      continue;
    }
    if (Array.isArray(current)) {
      for (const child of current.slice().reverse()) {
        pending.push(child);
      }
      continue;
    }
    if (current && typeof current === "object" && "props" in current) {
      const props = current.props as { children?: ReactNode };
      pending.push(props.children);
    }
  }

  return parts.join("");
}

function toDocsToc(toc: TocEntry[]): DocsTocItem[] {
  const items: DocsTocItem[] = [];

  for (const item of toc) {
    const title = textFromNode(item.title).trim();
    const id = item.url.replace(HASH_PREFIX_RE, "");
    if (!title || !id) {
      continue;
    }

    items.push({ depth: item.depth, id, title });
  }

  return items;
}

function footerLink(item: { name: ReactNode; url: string } | undefined) {
  if (!item) {
    return null;
  }

  return {
    title: typeof item.name === "string" ? item.name : item.url,
    url: item.url,
  };
}

function createPageLink(pageUrl: string) {
  // biome-ignore lint/correctness/noComponentHookFactories: server component made once per request; it holds no state, so a new identity cannot remount anything
  return function PageLink({ children, href }: { children?: ReactNode; href?: string }) {
    if (typeof href !== "string") {
      return children;
    }

    return <RichAnchor href={resolveDocsHref(href, pageUrl)}>{children}</RichAnchor>;
  };
}

export default async function DocPage(props: PageProps) {
  const params = await props.params;
  const slug = params.slug ?? [];

  if (isUnpublishedChangelogSlug(slug)) {
    notFound();
  }

  const page = source.getPage(slug);
  if (!page) {
    const folder = findFolderByPath(getFilteredPageTree().children, `/docs/${slug.join("/")}`);
    if (!folder || typeof folder.name !== "string") {
      notFound();
    }

    return (
      <DocsPage description={folderDescription(folder)} title={folder.name} toc={[]}>
        <DocsFolderIndex folder={folder} />
      </DocsPage>
    );
  }

  const { body: MDX, toc: pageToc } = await page.data.load();
  const markdownUrl = getPageMarkdownUrl(page);
  const githubUrl = getDocsGithubUrl(page);
  const pageUrl = getDocsPageUrl(page);
  const lastUpdated = getDocsLastUpdated(page);
  const toc = toDocsToc(isChangelogIndexSlug(slug) ? await getChangelogIndexToc() : pageToc);
  const neighbour = findNeighbour(
    filterPageTreeForPathname(getFilteredPageTree(), page.url),
    page.url,
  );

  return (
    <DocsPage
      description={page.data.description}
      footer={{
        next: footerLink(neighbour.next),
        previous: footerLink(neighbour.previous),
      }}
      full={page.data.full}
      githubUrl={githubUrl}
      lastUpdated={lastUpdated}
      markdownUrl={markdownUrl}
      pageUrl={pageUrl}
      title={page.data.title}
      toc={toc}
    >
      <MDX
        components={getMDXComponents({
          a: createPageLink(page.url),
          // biome-ignore lint/correctness/noComponentHookFactories: async server component made once per request; it holds no state, so a new identity cannot remount anything
          // biome-ignore lint/correctness/noNestedComponentDefinitions: it closes over this request's page, and MDX takes components as a map, so page cannot arrive as a prop
          OpenAPIPage: async (openApiProps) => (
            <OpenAPIPage
              {...openApiProps}
              showDescription={false}
              {...(await openapi.preloadOpenAPIPage(page))}
            />
          ),
        })}
      />
    </DocsPage>
  );
}

export function generateStaticParams() {
  return listDocsStaticParams();
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const slug = params.slug ?? [];

  if (isUnpublishedChangelogSlug(slug)) {
    notFound();
  }

  const image = getDocsOgImageUrl(slug);
  const page = source.getPage(slug);
  if (!page) {
    const folder = findFolderByPath(getFilteredPageTree().children, `/docs/${slug.join("/")}`);
    if (!folder || typeof folder.name !== "string") {
      notFound();
    }

    return {
      alternates: {
        canonical: `/docs/${slug.join("/")}`,
      },
      description: folderDescription(folder),
      openGraph: { images: [image] },
      title: folder.name,
      twitter: { card: "summary_large_image", images: [image] },
    };
  }

  const isHidden = page.data.hidden === true;

  return {
    alternates: {
      canonical: page.url,
    },
    description: page.data.description,
    openGraph: { images: [image] },
    robots: isHidden ? { follow: false, index: false } : undefined,
    title: page.data.title,
    twitter: { card: "summary_large_image", images: [image] },
  };
}

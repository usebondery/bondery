import { createOgImageResponse, OgTitled } from "@bondery/branding/og";
import { notFound } from "next/navigation";
import { DOCS_OG_IMAGE_FILE, getDocsOgTitle } from "@/lib/docs-og-image";
import { listDocsStaticParams } from "@/lib/docs-static-params";
import { OG_SUBTYPES } from "@/lib/og/subtypes";

type RouteContext = {
  params: Promise<{ slug: string[] }>;
};

/** One image per docs URL: `/og/docs/<docs slug>/image.webp`. */
async function GET(_req: Request, context: RouteContext) {
  const { slug } = await context.params;
  const docsSlug = slug.slice(0, -1);
  const title = slug.at(-1) === DOCS_OG_IMAGE_FILE ? getDocsOgTitle(docsSlug) : undefined;
  if (title === undefined) {
    notFound();
  }

  return createOgImageResponse(<OgTitled subtype={OG_SUBTYPES.docs} title={title} />);
}

function generateStaticParams() {
  return listDocsStaticParams().map(({ slug = [] }) => ({ slug: [...slug, DOCS_OG_IMAGE_FILE] }));
}

export { GET, generateStaticParams };
export const revalidate = false;

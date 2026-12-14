import {
  createOgImageResponse,
  OG_IMAGE_CONTENT_TYPE,
  OG_SIZE,
  OgTitled,
} from "@bondery/branding/og";
import { BLOG_CATEGORIES, getBlogCategoryTitle } from "@/lib/blog/categories";
import { OG_SUBTYPES } from "@/lib/og/subtypes";

type ImageProps = {
  params: Promise<{ category: string }>;
};

export const contentType = OG_IMAGE_CONTENT_TYPE;
export const size = OG_SIZE;

export function generateStaticParams() {
  return BLOG_CATEGORIES.map((category) => ({ category }));
}

export default async function Image({ params }: ImageProps) {
  const { category } = await params;
  const title = getBlogCategoryTitle(category);

  return createOgImageResponse(
    <OgTitled subtype={category === "all" ? undefined : OG_SUBTYPES.blog} title={title} />,
  );
}

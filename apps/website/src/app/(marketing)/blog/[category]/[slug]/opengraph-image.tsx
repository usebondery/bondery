import {
  createOgImageResponse,
  OG_IMAGE_CONTENT_TYPE,
  OG_SIZE,
  OgTitled,
} from "@bondery/branding/og";
import { notFound } from "next/navigation";
import { getAllSlugs, getPostMeta } from "@/app/(marketing)/blog/_lib";
import { OG_SUBTYPES } from "@/lib/og/subtypes";

type ImageProps = {
  params: Promise<{ category: string; slug: string }>;
};

export const contentType = OG_IMAGE_CONTENT_TYPE;
export const size = OG_SIZE;

export function generateStaticParams() {
  return getAllSlugs();
}

export default async function Image({ params }: ImageProps) {
  const { category, slug } = await params;
  const meta = getPostMeta(category, slug);
  if (!meta) {
    notFound();
  }

  return createOgImageResponse(<OgTitled subtype={OG_SUBTYPES.blog} title={meta.title} />);
}

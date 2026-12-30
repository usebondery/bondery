import { DocsNotFound } from "@/components/docs/DocsNotFound";
import { notFoundMetadata } from "@/components/not-found-view";

export const metadata = notFoundMetadata;

export default function DocsNotFoundPage() {
  return <DocsNotFound />;
}

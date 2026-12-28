import { defineConfig } from "fumadocs-mdx/config";
import remarkGfm from "remark-gfm";
import { remarkDocsMarkdown } from "./src/lib/mdx-markdown";
import { remarkRelatedCards } from "./src/lib/remark-related-cards";

export default defineConfig({
  mdxOptions: {
    providerImportSource: "@/components/mdx",
    rehypeCodeOptions: false,
    remarkPlugins: [remarkGfm, remarkRelatedCards, remarkDocsMarkdown],
    // The search dialog prints plain text, so records hold the content of elements, not tags.
    remarkStructureOptions: { filterElement: () => false },
  },
});

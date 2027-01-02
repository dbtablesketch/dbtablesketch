import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins";
import { loader } from "fumadocs-core/source";
import { pageSchema } from "fumadocs-core/source/schema";
import { applyMdxPreset } from "fumadocs-mdx/config";
import { defineDocs } from "fumadocs-mdx/macro";

import { remarkComponentTags } from "./docs/remark-component-tags";

/**
 * `searchTitle` is the page's title for search results and shared links alone: the sidebar and the
 * page's heading keep the short `title`, which says too little away from the docs (#1586). The docs of
 * an older tag have none.
 */
const docsPageSchema = pageSchema.extend({ searchTitle: pageSchema.shape.title.optional() });

/** User docs, copied from docs/wiki/ by scripts/sync-docs.ts before every build. */
const docs = defineDocs({
  dir: "content/docs",
  docs: {
    schema: docsPageSchema,
    // The default plugins, plus component tags such as `<InstallWithAi />` in the `.md` pages.
    // The highlighter has no DBML: its code blocks are shown in one color, not refused.
    mdxOptions: applyMdxPreset({
      remarkPlugins: [remarkComponentTags],
      rehypeCodeOptions: { ...rehypeCodeDefaultOptions, fallbackLanguage: "text" },
    }),
  },
});

export const source = loader({
  baseUrl: "/docs",
  source: docs.toFumadocsSource(),
});

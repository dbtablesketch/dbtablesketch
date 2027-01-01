import type { ExamplePage } from "../example-pages";

export const blogExample: ExamplePage = {
  id: "blog",
  title: "Blog Database Schema and ER Diagram",
  description:
    "A blog's database in 9 tables: users, posts, categories, tags, pictures, reactions and nested comments. With its ER diagram and SQL to copy.",
  heading: "Blog database schema",
  intro:
    "The database of a blog that several people write for. Posts wait for an editor before they are published, and readers comment, answer each other and react.",
  summary: "Posts, tags, pictures and comments that answer each other.",
  tableLines: {
    posts: "The articles, from the first draft to the archive",
    categories: "The sections of the blog; a post is in one at most",
    tags: "Words that posts are found by",
  },
  decisions: [
    {
      title: "An answer is a comment too",
      reason:
        "parent_id points to another row of the same table, so answers can go as deep as people like without a second table. When a comment is deleted, its answers go with it.",
      sql: [
        "ALTER TABLE comments ADD FOREIGN KEY (parent_id) REFERENCES comments (id) ON DELETE CASCADE;",
      ],
    },
    {
      title: "One reaction for each reader and post",
      reason:
        "The post and the user together are the primary key. Pressing Like twice cannot count twice, whatever the app does.",
      sql: ["CONSTRAINT reactions_pkey PRIMARY KEY (post_id, user_id)"],
    },
    {
      title: "Posts outlive their category and picture",
      reason:
        "Without its category or its cover a post simply has none. Its author is different: somebody with posts cannot be deleted, and is_active is there to switch the account off.",
      sql: [
        "ALTER TABLE posts ADD FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL;",
        "ALTER TABLE posts ADD FOREIGN KEY (cover_media_id) REFERENCES media (id) ON DELETE SET NULL;",
        "ALTER TABLE posts ADD FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE RESTRICT;",
      ],
    },
  ],
  sqlNotes: [],
  relatedSearchPage: "dbml-editor",
};

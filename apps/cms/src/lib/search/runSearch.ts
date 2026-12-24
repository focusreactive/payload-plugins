import type { Pool } from "pg";

import type { Locale } from "@/lib/types";

import type { SearchCollection, SearchHit } from "./types";

const TEXT_SEARCH_CONFIG: Record<Locale, string> = {
  en: "english",
  es: "spanish",
};

const MAX_DISTANCE = 0.75;

interface DbRow {
  collection: SearchCollection;
  document_id: string;
  total: string;
}

interface RunSearchParams {
  pool: Pool;
  query: string;
  embedding: number[] | null;
  locale: Locale;
  collections: readonly SearchCollection[];
  category?: string;
  limit: number;
  offset?: number;
}

// A title or summary match ranks first: the embedding of a short query can land far from the page it names.
// Each query word also matches as a word prefix with no stop-word list, so a stop word such as "how" and a word still being typed match too.
// The docs CTE filter must match siteReadsPublished in access.policy.ts, or total and paging count documents the site cannot show.
export async function runSearch({
  pool,
  query,
  embedding,
  locale,
  collections,
  category,
  limit,
  offset = 0,
}: RunSearchParams): Promise<{ hits: SearchHit[]; total: number }> {
  const { rows } = await pool.query<DbRow>(
    `WITH docs AS (
       SELECT 'post' AS collection, p.id, l.title, l.excerpt AS summary
       FROM posts p
       LEFT JOIN posts_locales l ON l._parent_id = p.id AND l._locale::text = $2
       WHERE p._status = 'published'
         AND (
           $6::text IS NULL
           OR EXISTS (
             SELECT 1
             FROM posts_rels pr
             JOIN categories c ON c.id = pr.categories_id
             WHERE pr.parent_id = p.id
               AND pr.path = 'categories'
               AND c.slug = $6
           )
         )
       UNION ALL
       SELECT 'page', p.id, l.title, l.meta_description
       FROM page p
       LEFT JOIN page_locales l ON l._parent_id = p.id AND l._locale::text = $2
       WHERE p._status = 'published'
         AND p._abvariantof_id IS NULL
         AND $6::text IS NULL
     ),
     scored AS (
       SELECT
         d.collection,
         d.id::text AS document_id,
         setweight(to_tsvector($3::regconfig, coalesce(d.title, '')), 'A')
           || setweight(to_tsvector($3::regconfig, coalesce(d.summary, '')), 'B') AS text,
         setweight(to_tsvector('simple', coalesce(d.title, '')), 'A')
           || setweight(to_tsvector('simple', coalesce(d.summary, '')), 'B') AS words,
         de.embedding <=> $1::vector AS distance
       FROM docs d
       LEFT JOIN document_embeddings de
         ON de.document_id = d.id::text
        AND de.collection::text = d.collection
        AND de.locale = $2
       WHERE d.collection = ANY($5::text[])
     ),
     prefixes AS (
       SELECT to_tsquery('simple', coalesce(string_agg(word || ':*', ' & '), '')) AS prefix_query
       FROM regexp_split_to_table(lower($4), '[^[:alnum:]]+') AS word
       WHERE word <> ''
     ),
     matched AS (
       SELECT
         collection,
         document_id,
         distance,
         text @@ q OR words @@ prefix_query AS matches,
         ts_rank(text, q) + ts_rank(words, prefix_query) AS keyword_rank
       FROM scored, websearch_to_tsquery($3::regconfig, $4) AS q, prefixes
     )
     SELECT collection, document_id, COUNT(*) OVER() AS total
     FROM matched
     WHERE matches OR distance < $7
     ORDER BY matches DESC, keyword_rank DESC, distance ASC NULLS LAST
     LIMIT $8 OFFSET $9`,
    [
      embedding ? `[${embedding.join(",")}]` : null,
      locale,
      TEXT_SEARCH_CONFIG[locale],
      query,
      collections,
      category ?? null,
      MAX_DISTANCE,
      limit,
      offset,
    ]
  );

  return {
    hits: rows.map((row) => ({ collection: row.collection, documentId: row.document_id })),
    total: rows.length > 0 ? Number.parseInt(rows[0].total, 10) : 0,
  };
}

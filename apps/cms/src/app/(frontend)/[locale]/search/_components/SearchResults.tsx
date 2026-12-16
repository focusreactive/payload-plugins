import { SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import NextImage from "next/image";

import { BlogCardGrid, BlogPostCard, BlogPostCardSkeleton } from "@/components/blog";
import { EmptyState } from "@/components/EmptyState";
import { NextLink } from "@/components/shared/NextLink";
import { search } from "@/lib/search/search";
import type { Locale } from "@/lib/types";

interface SearchResultsProps {
  query: string;
  locale: Locale;
}

export async function SearchResults({ query, locale }: SearchResultsProps) {
  const [t, result] = await Promise.all([getTranslations("search"), search({ locale, query })]);

  if (!result.success) {
    return (
      <EmptyState
        description={t("error.description")}
        icon={<SearchX aria-hidden className="size-8" />}
        title={t("error.title")}
      />
    );
  }

  if (result.data.length === 0) {
    return (
      <EmptyState
        description={t("noResults.description")}
        icon={<SearchX aria-hidden className="size-8" />}
        title={t("noResults.title", { query })}
      />
    );
  }

  return (
    <>
      <p className="mb-8 text-center text-small text-muted-foreground" role="status">
        {t("resultCount", { count: result.data.length, query })}
      </p>

      <BlogCardGrid>
        {result.data.map((item) => (
          <NextLink className="block" href={item.url} key={`${item.collection}-${item.documentId}`}>
            <BlogPostCard
              category={t(`types.${item.collection}`)}
              excerpt={item.summary}
              image={
                <NextImage
                  alt={item.imageAlt ?? ""}
                  className="object-cover"
                  fill
                  quality={85}
                  sizes="(max-width: 620px) 100vw, (max-width: 980px) 50vw, 33vw"
                  src={item.imageUrl ?? "/empty-placeholder.jpg"}
                />
              }
              title={item.title}
            />
          </NextLink>
        ))}
      </BlogCardGrid>
    </>
  );
}

export function SearchResultsSkeleton() {
  return (
    <BlogCardGrid>
      {Array.from({ length: 3 }).map((_, index) => (
        <BlogPostCardSkeleton key={index} />
      ))}
    </BlogCardGrid>
  );
}

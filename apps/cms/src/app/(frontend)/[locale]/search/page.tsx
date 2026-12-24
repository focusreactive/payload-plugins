import { TrackPage } from "@focus-reactive/payload-plugin-analytics/client";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { draftMode } from "next/headers";
import { Suspense } from "react";

import { SYNTHETIC_REFS } from "@/lib/plugins/analytics/SYNTHETIC_REFS";
import { capSearchQuery } from "@/lib/search/searchLimits";
import type { Locale } from "@/lib/types";
import { getSiteSettings } from "@/dal/getSiteSettings";
import type { Footer as FooterType, Header as HeaderType } from "@/payload-types";
import { Footer } from "@/collections/Footer/Component";
import { Header } from "@/collections/Header/Component";
import { DimWhilePending, PendingNavigationProvider } from "@/components/PendingNavigation";
import { SectionHeading } from "@/components/SectionHeading";

import { SearchResults, SearchResultsSkeleton } from "./_components/SearchResults";
import { SiteSearch } from "./_components/SiteSearch";

interface Args {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ query?: string }>;
}

export default async function SearchPage({ params, searchParams }: Args) {
  const [{ locale }, { query: rawQuery }] = await Promise.all([params, searchParams]);
  const query = capSearchQuery(rawQuery);
  const { isEnabled: draft } = await draftMode();
  const [siteSettings, t] = await Promise.all([
    getSiteSettings({ locale }),
    getTranslations("search"),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <TrackPage pageRef={SYNTHETIC_REFS.search} locale={locale} enabled={!draft} />
      <Header data={siteSettings.blog.header as HeaderType} />
      <main className="grow">
        <PendingNavigationProvider>
          <section className="pt-[clamp(48px,7vw,88px)]">
            <div className="mx-auto w-full max-w-containerMaxW px-containerBase">
              <SectionHeading
                align="center"
                as="h1"
                description={t("description")}
                eyebrow={t("eyebrow")}
                size="display-2"
                title={t("title")}
              />
              <SiteSearch initialQuery={query ?? ""} />
            </div>
          </section>

          <section className="pb-sectionBase pt-[clamp(28px,4vw,44px)]">
            <div className="mx-auto w-full max-w-containerMaxW px-containerBase">
              {query && (
                <DimWhilePending>
                  <Suspense fallback={<SearchResultsSkeleton />}>
                    <SearchResults locale={locale} query={query} />
                  </Suspense>
                </DimWhilePending>
              )}
            </div>
          </section>
        </PendingNavigationProvider>
      </main>
      <Footer data={siteSettings.blog.footer as FooterType} />
    </div>
  );
}

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "search" });

  return {
    robots: { follow: true, index: false },
    title: t("metaTitle"),
  };
}

import { TrackPage } from "@focus-reactive/payload-plugin-analytics/client";
import type { Metadata } from "next";
import { draftMode } from "next/headers";
import React from "react";

import { RenderBlocks } from "@/blocks/RenderBlocks";
import { RenderHero } from "@/blocks/RenderHero";
import { SYNTHETIC_REFS } from "@/lib/plugins/analytics/SYNTHETIC_REFS";
import { generateMeta } from "@/lib/utils/generateMeta";
import { generateNotFoundMeta } from "@/lib/utils/generateNotFoundMeta";
import { parseSlugToPath } from "@/lib/utils/parseSlugToPath";
import { BreadcrumbsJsonLd } from "@/components/seo/components";
import type { Locale } from "@/lib/types";
import { getAbOriginalPage } from "@/dal/getAbOriginalPage";
import { getPageBySlug } from "@/dal/getPageBySlug";
import { isEditingTheDraft } from "@/dal";
import { PayloadRedirects } from "@/components/PayloadRedirects";
import { redirect } from "@/lib/i18n/navigation";
import type { Footer as FooterType, Header as HeaderType } from "@/payload-types";
import { Footer } from "@/collections/Footer/Component";
import { Header } from "@/collections/Header/Component";

interface Args {
  params: Promise<{
    slug?: string[];
    locale: Locale;
  }>;
}

export default async function Page({ params }: Args) {
  const { slug = [], locale } = await params;
  const { decodedSegments, url } = parseSlugToPath(slug);

  if (decodedSegments[0] === "home") {
    return redirect({ href: `/${decodedSegments.slice(1).join("/")}`, locale });
  }

  const page = await getPageBySlug(decodedSegments, locale);
  const { isEnabled: draft } = await draftMode();
  const isEditorSignedIn = await isEditingTheDraft();

  if (!page) {
    return <PayloadRedirects url={url} locale={locale} />;
  }

  const original = await getAbOriginalPage(page, locale);

  const pageRef =
    decodedSegments[0] === "home" || decodedSegments.length === 0
      ? SYNTHETIC_REFS.home
      : `page:${page.id}`;

  return (
    <>
      <TrackPage pageRef={pageRef} locale={locale} enabled={!draft} />
      <Header data={page.header as HeaderType} editable={draft} />
      <main>
        <div>
          <BreadcrumbsJsonLd items={original?.breadcrumbs ?? page.breadcrumbs} locale={locale} />

          <PayloadRedirects disableNotFound url={url} locale={locale} />

          <RenderHero hero={page.hero} />
          <RenderBlocks
            blocks={page.blocks}
            editedDocument={
              draft && page.id !== undefined ? { collection: "page", id: page.id } : undefined
            }
            showsHiddenSections={isEditorSignedIn}
            locale={locale}
          />
        </div>
      </main>
      <Footer data={page.footer as FooterType} editable={draft} />
    </>
  );
}

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { slug = [], locale } = await params;
  const { decodedSegments } = parseSlugToPath(slug);

  const page = await getPageBySlug(decodedSegments, locale);

  if (!page) {
    return generateNotFoundMeta({ locale });
  }

  return generateMeta({
    collection: "page",
    doc: page,
    locale,
  });
}

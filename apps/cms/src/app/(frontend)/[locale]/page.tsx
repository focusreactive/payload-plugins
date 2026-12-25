import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PayloadRedirects } from "@/components/PayloadRedirects";
import { I18N_CONFIG } from "@/lib/config/i18n";
import { generateMeta } from "@/lib/utils/generateMeta";
import type { Locale } from "@/lib/types";
import { getPageBySlug } from "@/dal/getPageBySlug";

import Page from "./[...slug]/page";
import { HomePlaceholder } from "./_components/HomePlaceholder";

interface Props {
  params: Promise<{ locale: Locale }>;
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;

  if (await getPageBySlug(["home"], locale)) {
    return <Page params={params} />;
  }

  return (
    <>
      <PayloadRedirects disableNotFound url="/" locale={locale} />
      <HomePlaceholder locale={locale} />
    </>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const page = await getPageBySlug(["home"], locale);
  if (!page) {
    const t = await getTranslations({ locale, namespace: "homePlaceholder" });
    return { robots: { follow: true, index: false }, title: t("title") };
  }
  return generateMeta({ collection: "page", doc: page, locale });
}

export async function generateStaticParams() {
  return I18N_CONFIG.locales.map((locale) => ({
    locale: locale.code,
  }));
}

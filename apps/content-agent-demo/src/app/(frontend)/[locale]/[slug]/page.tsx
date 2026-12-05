import config from "@payload-config";
import { notFound } from "next/navigation";
import { getPayload } from "payload";

import { type Locale, LOCALES } from "@/lib/locales";
import { previewUser } from "@/lib/previewUser";

import { LivePreviewListener } from "../../_components/LivePreviewListener";
import { RenderBlocks } from "../../_components/RenderBlocks";
import { SiteHeader } from "../../_components/SiteHeader";

export default async function SlugPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;

  if (!LOCALES.includes(locale as Locale)) {
    notFound();
  }

  const payload = await getPayload({ config });
  const user = await previewUser(payload);
  const draft = Boolean(user);
  const result = await payload.find({
    collection: "pages",
    draft,
    overrideAccess: false,
    user,
    where: { slug: { equals: slug } },
    locale: locale as Locale,
    limit: 1,
  });

  const page = result.docs[0];
  if (!page) {
    notFound();
  }

  return (
    <>
      <SiteHeader locale={locale as Locale} />
      <main className="wrap">
        {draft ? (
          <LivePreviewListener
            serverURL={process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4042"}
          />
        ) : null}
        <RenderBlocks blocks={page.blocks} />
      </main>
    </>
  );
}

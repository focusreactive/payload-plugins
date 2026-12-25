import { getTranslations } from "next-intl/server";

import { ButtonVariant, buttonVariants } from "@/components/button";
import { SectionHeading } from "@/components/SectionHeading";
import { NextLink } from "@/components/shared/NextLink";
import type { Locale } from "@/lib/types";

export async function HomePlaceholder({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "homePlaceholder" });

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-10 px-containerBase py-sectionBase">
      <SectionHeading
        align="center"
        as="h1"
        description={t("description")}
        size="h-section"
        title={t("title")}
      />
      <NextLink
        className={buttonVariants({ variant: ButtonVariant.Primary })}
        href="/admin"
        prefetch={false}
      >
        {t("openAdmin")}
      </NextLink>
    </main>
  );
}

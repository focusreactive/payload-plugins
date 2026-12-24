import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter } from "next/font/google";
import { hasLocale } from "next-intl";
import { getMessages } from "next-intl/server";
import { draftMode } from "next/headers";
import { notFound } from "next/navigation";
import React from "react";

import { VisualEditing } from "@focus-reactive/payload-plugin-visual-editing/client";

import { isEditingTheDraft } from "@/dal";
import { SITE_ICON_PATH } from "@/lib/constants/siteIcon";
import { Providers } from "@/lib/context";
import { routing } from "@/lib/i18n/routing";
import { AnalyticsProviderClient } from "@/lib/plugins/analytics/AnalyticsProviderClient";
import type { Locale } from "@/lib/types";
import { VisualEditingEditRouter } from "@/components/VisualEditingEditRouter";
import { VisualEditingSession } from "@/components/VisualEditingSession";

// Inter with the optical-size axis: `font-variation-settings: "opsz" 32` in
// styles.css pins it to the Display cut the design uses at every size.
const inter = Inter({
  axes: ["opsz"],
  display: "swap",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-inter",
});

const ibmPlexMono = IBM_Plex_Mono({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-ibm-plex-mono",
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  icons: { icon: SITE_ICON_PATH },
};

export const viewport: Viewport = {
  initialScale: 1,
  themeColor: [{ color: "#000000" }],
  width: "device-width",
};

interface Props {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function RootLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  const { isEnabled: draft } = await draftMode();
  const isEditorSignedIn = await isEditingTheDraft();
  const messages = await getMessages();

  return (
    <html lang={locale} data-theme="light" className={`${inter.variable} ${ibmPlexMono.variable}`}>
      <head />
      <body>
        <AnalyticsProviderClient measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? ""}>
          <Providers locale={locale as Locale} messages={messages}>
            {draft ? (
              <VisualEditingSession isEditorSignedIn={isEditorSignedIn}>
                <VisualEditing.Toggle />
                <VisualEditing.Overlay locale={locale}>{children}</VisualEditing.Overlay>
                <VisualEditingEditRouter />
              </VisualEditingSession>
            ) : (
              children
            )}
          </Providers>
        </AnalyticsProviderClient>
      </body>
    </html>
  );
}

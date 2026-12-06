"use client";

import Script from "next/script";
import { MEASUREMENT_ID } from "../../constants/ga4";

interface Ga4ScriptsProps {
  measurementId: string;
}

export function Ga4Scripts({ measurementId }: Ga4ScriptsProps) {
  if (!MEASUREMENT_ID.test(measurementId)) {
    console.error(`[analytics] "${measurementId}" is not a GA4 measurement id; GA4 is not loaded`);
    return null;
  }

  const initScript = `
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', ${JSON.stringify(measurementId)}, { send_page_view: false });
  `;

  return (
    <>
      <Script
        id="ga4-script"
        src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        strategy="afterInteractive"
      />

      <Script id="ga4-init" strategy="afterInteractive">
        {initScript}
      </Script>
    </>
  );
}

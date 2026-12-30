"use client";

import React from "react";
import { useLivePreview } from "@payloadcms/live-preview-react";
import { ExperimentTracker } from "@focus-reactive/payload-plugin-ab/analytics/client";
import type { Page } from "@/payload-types";
import { RenderBlocks } from "../../../components/RenderBlocks";

interface Props {
  initialData: Page;
  serverURL: string;
}

export function PageClient({ initialData, serverURL }: Props) {
  const { data } = useLivePreview<Page>({
    depth: 1,
    initialData,
    serverURL,
  });

  const original = typeof data._abVariantOf === "object" ? data._abVariantOf : null;

  return (
    <div>
      <ExperimentTracker experimentId={`/${(original ?? data).slug}`} />
      <RenderBlocks blocks={data.sections ?? []} />
    </div>
  );
}

"use client";

import type React from "react";

import { Link as LocalizedLink } from "@/lib/i18n/navigation";
import { usePrefetchOf } from "./previewLinks";

export function Link({ prefetch, ...props }: React.ComponentProps<typeof LocalizedLink>) {
  return <LocalizedLink prefetch={usePrefetchOf(prefetch)} {...props} />;
}

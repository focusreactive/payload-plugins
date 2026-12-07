"use client";

import BaseLink from "next/link";
import type React from "react";

import { usePrefetchOf } from "../Link/previewLinks";

export function NextLink({ prefetch, ...props }: React.ComponentProps<typeof BaseLink>) {
  return <BaseLink prefetch={usePrefetchOf(prefetch)} {...props} />;
}

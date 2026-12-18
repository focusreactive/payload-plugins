import config from "@payload-config";
import { route } from "@focus-reactive/payload-plugin-guard";
import { redirect } from "next/navigation";

import { getAdminSettings } from "@/dal";
import type { Media } from "@/payload-types";

export const GET = route({
  config,
  method: "GET",
  kind: "public",
  handler: async () => {
    const { icon } = await getAdminSettings();
    redirect((icon as Media | null | undefined)?.url ?? "/favicon.svg");
  },
});

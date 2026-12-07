import config from "@payload-config";
import { route } from "@focus-reactive/payload-plugin-guard";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

import { localPath } from "@/lib/utils/localPath";

export const GET = route({
  config,
  method: "GET",
  kind: "public",
  input: (raw) => ({ path: localPath(String((raw as { path?: unknown }).path ?? "")) ?? "/" }),
  handler: async ({ input }) => {
    (await draftMode()).disable();
    redirect(input.path);
  },
});

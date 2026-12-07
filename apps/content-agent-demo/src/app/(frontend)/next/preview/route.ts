import config from "@payload-config";
import { GuardError, route } from "@focus-reactive/payload-plugin-guard";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

import { canPreviewDrafts } from "@/access.policy";
import { localPath } from "@/lib/localPath";

export const GET = route({
  config,
  method: "GET",
  kind: "panel",
  gate: canPreviewDrafts,
  input: (raw) => {
    const path = localPath(String((raw as { path?: unknown }).path ?? ""));
    if (!path) throw new GuardError(400, "Invalid path");
    return { path };
  },
  handler: async ({ input }) => {
    (await draftMode()).enable();
    redirect(input.path);
  },
});

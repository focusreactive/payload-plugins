import config from "@payload-config";
import { GuardError, route } from "@focus-reactive/payload-plugin-guard";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

import { accessPolicy } from "@/access.policy";
import { localPath } from "@/lib/utils/localPath";

export const GET = route({
  config,
  method: "GET",
  kind: "panel",
  gate: accessPolicy.plugins["visual-editing"].preview,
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

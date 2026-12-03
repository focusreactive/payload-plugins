import { draftMode, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createLocalReq } from "payload";

import { accessPolicy } from "@/access.policy";
import { getPayloadClient } from "@/dal";
import { localPath } from "@/lib/utils/localPath";

export async function GET(request: Request): Promise<Response> {
  const path = localPath(new URL(request.url).searchParams.get("path"));
  if (!path) return new Response("Invalid path", { status: 400 });

  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: await headers() });
  const req = await createLocalReq({ user: user ?? undefined }, payload);
  if (!(await accessPolicy.plugins["visual-editing"].preview({ req }))) {
    return new Response("Sign in to the admin to preview drafts", { status: 401 });
  }

  (await draftMode()).enable();
  redirect(path);
}

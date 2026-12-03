import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { getPayload } from "payload";

import config from "@/payload.config";

// Enables Next.js draft mode, then redirects to the requested frontend path.
// Live Preview points its iframe here so the page renders draft content (with
// the stega markers the visual-editing overlay needs).
export async function GET(req: Request) {
  const path = new URL(req.url).searchParams.get("path");

  // Same-origin relative paths only - block open redirects.
  if (!path || !path.startsWith("/") || path.startsWith("//")) {
    return new Response("Invalid path", { status: 400 });
  }

  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: req.headers });
  if (user?.collection !== payload.config.admin.user) {
    return new Response("Sign in to the admin to preview drafts", { status: 401 });
  }

  (await draftMode()).enable();
  redirect(path);
}

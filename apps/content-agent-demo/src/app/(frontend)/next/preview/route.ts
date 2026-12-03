import config from "@payload-config";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { getPayload } from "payload";

export async function GET(req: Request) {
  const path = new URL(req.url).searchParams.get("path");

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

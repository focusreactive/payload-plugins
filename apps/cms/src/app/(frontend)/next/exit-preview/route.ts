import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

import { localPath } from "@/lib/utils/localPath";

export async function GET(request: Request): Promise<Response> {
  (await draftMode()).disable();
  redirect(localPath(new URL(request.url).searchParams.get("path")) ?? "/");
}

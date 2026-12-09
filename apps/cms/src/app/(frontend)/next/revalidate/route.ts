import { revalidateOwnScopedTag } from "@/lib/utils/scopedCache";
import { parseRevalidatedTags, presentsRevalidateSecret } from "@/lib/utils/websiteCache";

const MAX_BODY_BYTES = 64 * 1024;
const answer = (status: number) => new Response(null, { status });

// Not a guard route(): that one starts Payload, and the Website contour that serves this has no database.
export const POST = async (request: Request): Promise<Response> => {
  if (process.env.APP_CONTOUR !== "website" || !process.env.WEBSITE_REVALIDATE_SECRET) {
    return answer(404);
  }
  if (!presentsRevalidateSecret(request.headers.get("authorization"))) {
    return answer(401);
  }
  if (request.headers.get("content-type") !== "application/json") {
    return answer(415);
  }
  const declared = Number(request.headers.get("content-length") ?? Number.NaN);
  if (!Number.isInteger(declared) || declared > MAX_BODY_BYTES) {
    return answer(413);
  }
  const body = await request.text();
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
    return answer(413);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return answer(400);
  }
  const tags = parseRevalidatedTags(raw);
  if (!tags) {
    return answer(400);
  }
  for (const { expireNow, tag } of tags) {
    revalidateOwnScopedTag(tag, expireNow ? { expire: 0 } : "max");
  }
  return answer(204);
};

import { del } from "@vercel/blob";
import type { CollectionAfterErrorHook, CollectionBeforeValidateHook } from "payload";

import type { Media } from "@/payload-types";

const CLIENT_UPLOAD_KEY = "clientUploadKey";

const keyOf = (doc: Partial<Media> | null | undefined) =>
  [doc?.prefix, doc?._objectKey, doc?.filename].filter(Boolean).join("/");

// An update that uploads nothing carries the stored key too, and that file must survive a failed request.
export const rememberClientUploadKey: CollectionBeforeValidateHook<Media> = ({
  data,
  originalDoc,
  req,
}) => {
  if (data?._objectKey && data.filename && keyOf(data) !== keyOf(originalDoc)) {
    req.context[CLIENT_UPLOAD_KEY] = keyOf(data);
  }

  return data;
};

export const deleteFailedClientUpload: CollectionAfterErrorHook = async ({ req }) => {
  const key = req.context[CLIENT_UPLOAD_KEY];
  const token = process.env.BLOB_READ_WRITE_TOKEN;

  if (typeof key !== "string" || !token) {
    return;
  }

  try {
    await del(key, { token });
  } catch (error) {
    req.payload.logger.error({ err: error, msg: `Could not delete failed client upload ${key}` });
  }
};

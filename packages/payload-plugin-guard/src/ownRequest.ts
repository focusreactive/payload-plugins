import { isolateObjectProperty, type PayloadRequest } from "payload";

const origins = new WeakMap<object, PayloadRequest>();

export const originOf = (req: PayloadRequest) => origins.get(req) ?? req;

// Payload writes the locale and the context of a Local API call onto the request, where the operations running beside it would read them.
export const ownRequest = (req: PayloadRequest, hasOwnContext: boolean): PayloadRequest => {
  const own = isolateObjectProperty(req, [
    "locale",
    "fallbackLocale",
    ...(hasOwnContext ? (["context"] as const) : []),
  ]);
  origins.set(own, originOf(req));
  return own;
};

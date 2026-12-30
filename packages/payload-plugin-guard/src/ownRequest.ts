import { isolateObjectProperty, type PayloadRequest, type RequestContext } from "payload";

const origins = new WeakMap<object, PayloadRequest>();

export const originOf = (req: PayloadRequest) => origins.get(req) ?? req;

// Payload writes the locale and the context of a Local API call onto the request, where the operations running beside it would read them.
export const withOwnRequest = async <T>(
  req: PayloadRequest,
  context: RequestContext | undefined,
  run: (own: PayloadRequest) => Promise<T>
): Promise<T> => {
  const own = isolateObjectProperty(req, [
    "locale",
    "fallbackLocale",
    ...(context ? (["context"] as const) : []),
  ]);
  origins.set(own, originOf(req));
  try {
    return await run(own);
  } finally {
    if (context) {
      const added = Object.entries(own.context).filter(
        ([key]) => !(key in context || key in req.context)
      );
      Object.assign(req.context, Object.fromEntries(added));
    }
  }
};

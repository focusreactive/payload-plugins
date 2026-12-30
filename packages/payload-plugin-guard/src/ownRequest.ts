import { isolateObjectProperty, type PayloadRequest, type RequestContext } from "payload";

const origins = new WeakMap<object, PayloadRequest>();

export const originOf = (req: PayloadRequest) => origins.get(req) ?? req;

/** Keeps the given keys to itself and reads and writes every other key in the context of the request. */
const contextOver = (req: PayloadRequest, own: RequestContext): RequestContext => {
  const holderOf = (key: PropertyKey) => (Object.hasOwn(own, key) ? own : req.context);
  return new Proxy(own, {
    get: (_, key) => Reflect.get(holderOf(key), key),
    set: (_, key, value) => Reflect.set(holderOf(key), key, value),
    has: (_, key) => Reflect.has(holderOf(key), key),
    deleteProperty: (_, key) => Reflect.deleteProperty(holderOf(key), key),
    ownKeys: () => [...new Set([...Reflect.ownKeys(own), ...Reflect.ownKeys(req.context)])],
    getOwnPropertyDescriptor: (_, key) => {
      const descriptor = Reflect.getOwnPropertyDescriptor(holderOf(key), key);
      return descriptor && { ...descriptor, configurable: true };
    },
  });
};

// Payload writes the locale and the context of a Local API call onto the request, where the operations running beside it would read them.
export const ownRequest = (req: PayloadRequest, context?: RequestContext): PayloadRequest => {
  req.context ??= {};
  const isolated = isolateObjectProperty(req, ["locale", "fallbackLocale", "payloadDataLoader"]);
  // Related documents load through the request that made the loader, so a shared one would read them in the locale and context of another call.
  isolated.payloadDataLoader = undefined as never;
  const ownContext = context && contextOver(req, { ...context });
  const own = ownContext
    ? new Proxy(isolated, {
        get: (target, key) => (key === "context" ? ownContext : Reflect.get(target, key)),
        set: (target, key, value) => {
          if (key !== "context") return Reflect.set(target, key, value);
          Object.assign(ownContext, value);
          return true;
        },
      })
    : isolated;
  origins.set(own, originOf(req));
  return own;
};

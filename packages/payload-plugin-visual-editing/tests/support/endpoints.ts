import type { EndpointCaller, EndpointReply } from "../../src/shared/endpointCaller";
import type { AdminOfThePage, Endpoints } from "../../src/client/inlineEditing/editRoutes";
import type { MediaApi } from "../../src/shared/mediaApi";

export type Posted = { through: string; path: string; body: unknown };

export type Told = { through: string; message: unknown };

export type Reply = (posted: Posted) => Promise<EndpointReply>;

export type EndpointsInMemory = Endpoints & {
  posted: Posted[];
  told: Told[];
  replyOnce(reply: Reply): void;
  replyAlways(reply: Reply): void;
  windowOf(admin: AdminOfThePage | null): Window | null;
};

export const SAVED: EndpointReply = { answer: { saved: true }, ok: true };

export const endpointsInMemory = (adminAtOf?: (adminWindow: Window) => AdminOfThePage) => {
  const posted: Posted[] = [];
  const told: Told[] = [];
  const replies: Reply[] = [];
  let lastingReply: Reply = () => Promise.resolve(SAVED);
  const callers = new Map<string, EndpointCaller>();
  const mediaApis = new Map<string, MediaApi>();
  const callerThrough = (through: string): EndpointCaller => {
    const known = callers.get(through);
    if (known) return known;
    const caller: EndpointCaller = {
      post: (path, body) => {
        const call = { body, path, through };
        posted.push(call);
        return (replies.shift() ?? lastingReply)(call);
      },
    };
    callers.set(through, caller);
    return caller;
  };
  const mediaApiThrough = (through: string): MediaApi => {
    const known = mediaApis.get(through);
    if (known) return known;
    const caller = callerThrough(through);
    const mediaApi: MediaApi = {
      list: (request) => caller.post("media", request),
      upload: (field, collection) => caller.post("upload", { ...field, collection }),
    };
    mediaApis.set(through, mediaApi);
    return mediaApi;
  };
  const adminInMemory = (name: string): AdminOfThePage => ({
    askForTheState: (request) => {
      told.push({ message: request, through: `form of ${name}` });
    },
    endpoint: callerThrough(name),
    endpointMediaApi: mediaApiThrough(name),
    formMediaApi: mediaApiThrough(`form of ${name}`),
    pickMedia: (request) => {
      told.push({ message: request, through: `form of ${name}` });
      return true;
    },
    rows: {
      operate: (field, operation) => {
        told.push({ message: { ...field, operation }, through: `form of ${name}` });
        return Promise.resolve({ ok: true });
      },
      optionsOf: () => Promise.resolve(null),
      templatesOf: () => Promise.resolve([]),
    },
    tell: (message) => {
      told.push({ message, through: name });
    },
  });
  const admins = new Map<Window, AdminOfThePage>();
  const adminAt = (adminWindow: Window): AdminOfThePage => {
    const known = admins.get(adminWindow);
    if (known) return known;
    const admin = adminAtOf?.(adminWindow) ?? adminInMemory(`admin ${admins.size + 1}`);
    admins.set(adminWindow, admin);
    return admin;
  };
  const windowOf = (admin: AdminOfThePage | null): Window | null =>
    [...admins].find(([, known]) => known === admin)?.[0] ?? null;
  const endpoints: EndpointsInMemory = {
    adminAt,
    mediaApiOfThePage: mediaApiThrough("page"),
    ofThePage: callerThrough("page"),
    posted,
    replyAlways(reply) {
      lastingReply = reply;
    },
    replyOnce(reply) {
      replies.push(reply);
    },
    told,
    windowOf,
  };
  return endpoints;
};

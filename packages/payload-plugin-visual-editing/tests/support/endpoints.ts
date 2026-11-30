import type { EndpointCaller, EndpointReply } from "../../src/shared/endpointCaller";
import type { Endpoints } from "../../src/client/inlineEditing/editRoutes";
import type { MediaApi } from "../../src/shared/mediaApi";

export type Posted = { through: string; path: string; body: unknown };

export type EndpointsInMemory = Endpoints & { posted: Posted[] };

const SAVED: EndpointReply = { answer: { saved: true }, ok: true };

export const endpointsInMemory = (): EndpointsInMemory => {
  const posted: Posted[] = [];
  const callers = new Map<string, EndpointCaller>();
  const mediaApis = new Map<string, MediaApi>();
  const callerThrough = (through: string): EndpointCaller => {
    const known = callers.get(through);
    if (known) return known;
    const caller: EndpointCaller = {
      post: (path, body) => {
        posted.push({ body, path, through });
        return Promise.resolve(SAVED);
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
  const admins = new Map<Window, string>();
  const nameOf = (adminWindow: Window): string => {
    const name = admins.get(adminWindow) ?? `admin ${admins.size + 1}`;
    admins.set(adminWindow, name);
    return name;
  };
  return {
    mediaApiOfTheForm: (adminWindow) => mediaApiThrough(`form of ${nameOf(adminWindow)}`),
    mediaApiOfThePage: mediaApiThrough("page"),
    mediaApiThroughTheAdmin: (adminWindow) => mediaApiThrough(nameOf(adminWindow)),
    ofThePage: callerThrough("page"),
    posted,
    throughTheAdmin: (adminWindow) => callerThrough(nameOf(adminWindow)),
  };
};

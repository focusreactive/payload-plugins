import type { Payload, PayloadRequest } from "payload";

declare const payload: Payload;
declare const req: PayloadRequest;
declare const options: { overrideAccess?: boolean };

export const caught = () => payload.find({ collection: "pages" });
export const caughtThroughRequest = () =>
  req.payload.update({ collection: "pages", id: 1, data: {} });
export const caughtWhenOverridden = () =>
  payload.count({ collection: "pages", overrideAccess: false, ...options });
export const passes = () => payload.findByID({ collection: "pages", id: 1, overrideAccess: false });

// security-allow local-api: seeds the fixture before any user exists
export const allowed = () => payload.create({ collection: "pages", data: {} });

// security-allow local-api: too short
export const rejected = () => payload.delete({ collection: "pages", id: 1 });

const notPayload = { find: (query: { collection: string }) => query.collection };
export const arrayFind = () => [1, 2, 3].find((value) => value > 1);
export const otherFind = () => notPayload.find({ collection: "pages" });

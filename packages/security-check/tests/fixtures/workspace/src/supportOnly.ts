import type { Payload } from "payload";

declare const payload: Payload;

export const seed = () => payload.create({ collection: "pages", data: {} });

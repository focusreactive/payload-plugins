import type { Payload } from "payload";

declare const payload: Payload;

export const operate = () => payload.find({ collection: "pages" });

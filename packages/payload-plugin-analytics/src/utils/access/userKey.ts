import type { PayloadRequest } from "payload";

export const userKeyOf = (req: PayloadRequest): string =>
  req.user ? `${req.user.collection}:${String(req.user.id)}` : "anonymous";

import type { Payload } from "payload";

declare const payload: Payload;
declare const notPayload: { find: (query: { collection: string }) => string };

export const destructured = () => {
  const { find } = payload;
  return find({ collection: "pages" });
};
export const destructuredRenamed = () => {
  const { update: change } = payload;
  return change;
};
export const destructuredParameter = ({ create }: Payload) => create;
export const destructuredAssignment = () => {
  // oxlint-disable-next-line prefer-const
  let remove: Payload["delete"];
  ({ delete: remove } = payload);
  return remove;
};
export const aliased = () => {
  const lookup = payload.find;
  return lookup;
};
export const bound = () => payload.find.bind(payload);
export const bracket = () => payload["find"]({ collection: "pages" });
export const optionalCall = () => payload.find?.({ collection: "pages" });
export const dynamicKey = (method: "find" | "count") => payload[method];
export const passesBracket = () =>
  payload["findByID"]({ collection: "pages", id: 1, overrideAccess: false });
export const passesDestructuredNotPayload = () => {
  const { find } = notPayload;
  return find({ collection: "pages" });
};

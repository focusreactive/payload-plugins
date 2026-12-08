export const caught = (payload) => payload.find({ collection: "pages" });
export const caughtThroughRequest = (req) => req.payload.update({ collection: "pages" });
export const caughtDestructured = (payload) => {
  const { create } = payload;
  return create;
};
export const passes = (payload) => payload.findByID({ collection: "pages", overrideAccess: false });
export const otherReceiver = (cache) => cache.find({ collection: "pages" });

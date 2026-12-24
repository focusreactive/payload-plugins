import type { Payload } from "payload";

declare const payload: Payload;
const database = { db: { drop: () => undefined } };

export const caught = () => payload.db.connect?.();
export const caughtDestructured = () => {
  const { db } = payload;
  return db;
};

export const caughtBracket = () => payload["db"];

// security-allow payload-db: the migration runner owns the connection
export const allowed = () => payload.db.destroy?.();

// security-allow payload-db: short
export const rejected = () => payload.db.name;

export const otherDb = () => database.db.drop();

import type { Field } from "payload";

import { registry } from "./registry";

export type IsLocked = (doc: Record<string, unknown>) => boolean;

interface FieldAccessArgs {
  doc?: Record<string, unknown>;
  data?: Record<string, unknown>;
}

type FieldAccess = (args: never) => unknown;

export const isFieldLock = (access: unknown): access is FieldAccess =>
  typeof access === "function" && registry.fieldLocks.has(access);

export const bothAllow = (first: FieldAccess, second: FieldAccess) => {
  const combined = async (args: never) =>
    (await first(args)) === true && (await second(args)) === true;
  registry.fieldLocks.add(combined);
  return combined;
};

export const lockField = <F extends Field>(field: F, isLocked: IsLocked): F => {
  const access = (field as { access?: { update?: FieldAccess } }).access;
  // `nobody` is already stricter, and a hand-written function has to reach the boot audit, which refuses it.
  if (access?.update && !isFieldLock(access.update)) {
    return field;
  }
  const lock = ({ doc, data }: FieldAccessArgs) => !isLocked(doc ?? data ?? {});
  registry.fieldLocks.add(lock);
  return {
    ...field,
    access: { ...access, update: access?.update ? bothAllow(access.update, lock) : lock },
  };
};

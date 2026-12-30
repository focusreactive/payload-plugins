import type { Field } from "payload";

import { nobody } from "./predicates";
import type { AccessibleField } from "./fields";
import { type FieldAccess, registry } from "./registry";

export type IsLocked = (doc: Record<string, unknown>) => boolean;

interface FieldAccessArgs {
  doc?: Record<string, unknown>;
  data?: Record<string, unknown>;
}

const lockOf = (access: unknown) =>
  typeof access === "function" ? registry.fieldLocks.get(access) : undefined;

export const isOnlyLocks = (access: unknown) => lockOf(access)?.handWritten === false;

const bothAllow = (first: FieldAccess, second: FieldAccess) => async (args: never) =>
  (await first(args)) === true && (await second(args)) === true;

// On the field as well as on its access: a plugin that wraps the access of a locked field copies the field, and the policy then replaces the wrapped function.
const LOCK = Symbol.for("@focus-reactive/payload-plugin-guard/field-lock");
type MaybeLocked = Partial<Record<typeof LOCK, FieldAccess>>;

const lockHeldBy = (field: AccessibleField) =>
  (field as MaybeLocked)[LOCK] ?? lockOf(field.access?.update)?.lock;

/** The policy's rule for a field, together with the lock the field holds. */
export const withLockOf = (fields: Iterable<AccessibleField>, rule: unknown) => {
  const lock = [...fields].map(lockHeldBy).find(Boolean);
  if (!lock) return rule;
  const combined = bothAllow(rule as FieldAccess, lock);
  registry.fieldLocks.set(combined, { lock, handWritten: false });
  return combined;
};

/** Puts back a lock that was lost with the access of its field, because another plugin replaced that access. */
export const restoreLock = (field: AccessibleField) => {
  const lock = lockHeldBy(field);
  if (!lock || field.access?.update) return;
  registry.fieldLocks.set(lock, { lock, handWritten: false });
  field.access = { ...field.access, update: lock };
};

export const lockField = <F extends Field>(field: F, isLocked: IsLocked): F => {
  const access = (field as { access?: { update?: FieldAccess } }).access;
  const own = access?.update;
  if (own === nobody) return field;
  const isOpen: FieldAccess = ({ doc, data }: FieldAccessArgs) => !isLocked(doc ?? data ?? {});
  const before = lockOf(own);
  const lockBefore = (field as MaybeLocked)[LOCK];
  const lock = lockBefore ? bothAllow(lockBefore, isOpen) : isOpen;
  const update = own ? bothAllow(own, isOpen) : isOpen;
  registry.fieldLocks.set(update, {
    lock,
    // The boot audit refuses a hand-written function unless the policy replaces it.
    handWritten: before ? before.handWritten : Boolean(own),
  });
  return { ...field, [LOCK]: lock, access: { ...access, update } };
};

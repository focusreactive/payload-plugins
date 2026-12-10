import type { IsoDateTime, LocaleCode } from "./primitives.js";

type LocalesInProjectOrder = readonly LocaleCode[];

type RunOf<Status extends string> = {
  status: Status;
  locales: LocalesInProjectOrder;
  queuedAt: IsoDateTime;
  undelivered: LocalesInProjectOrder;
  mayAct: boolean;
};

export type DocumentRunState =
  | RunOf<"queued">
  | (RunOf<"running"> & { current: LocaleCode })
  | (RunOf<"failed"> & { failedLocale: LocaleCode; message: string });

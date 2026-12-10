import type { IsoDateTime, LocaleCode } from "./primitives.js";

type LocalesInProjectOrder = readonly LocaleCode[];

type RunOf<Status extends string> = {
  status: Status;
  locales: LocalesInProjectOrder;
  queuedAt: IsoDateTime;
  undelivered: LocalesInProjectOrder;
};

export type DocumentRun =
  | RunOf<"queued">
  | (RunOf<"running"> & { current: LocaleCode })
  | (RunOf<"failed"> & { failedLocale: LocaleCode; message: string });

export type DocumentRunState = DocumentRun & { may: { run: boolean; cancel: boolean } };

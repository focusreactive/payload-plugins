import type { FormState } from "payload";

export const ROWS_SETTLE_TIME_LIMIT_MS = 4000;

export const ROWS_SETTLE_CHECK_MS = 20;

export const holdsALoadingRow = (formState: FormState): boolean =>
  Object.values(formState).some((field) => field.rows?.some((row) => row.isLoading === true));

const waitFor = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export const haveRowsSettled = async (readFormState: () => FormState): Promise<boolean> => {
  const startedAt = Date.now();
  while (holdsALoadingRow(readFormState())) {
    if (Date.now() - startedAt >= ROWS_SETTLE_TIME_LIMIT_MS) return false;
    await waitFor(ROWS_SETTLE_CHECK_MS);
  }
  return true;
};

export type WriteOnceSettled = (
  readFormState: () => FormState,
  write: () => void,
  refuse: () => void
) => void;

export function createWritesOfASettledForm(): WriteOnceSettled {
  let waiting: Promise<void> | null = null;

  const writeInTurn = async (
    earlier: Promise<void> | null,
    readFormState: () => FormState,
    write: () => void,
    refuse: () => void
  ) => {
    await earlier;
    if (await haveRowsSettled(readFormState)) write();
    else refuse();
  };

  const forgetOnceWritten = async (inTurn: Promise<void>) => {
    await inTurn;
    if (waiting === inTurn) waiting = null;
  };

  return (readFormState, write, refuse) => {
    if (!waiting && !holdsALoadingRow(readFormState())) {
      write();
      return;
    }
    const inTurn = writeInTurn(waiting, readFormState, write, refuse);
    waiting = inTurn;
    void forgetOnceWritten(inTurn);
  };
}

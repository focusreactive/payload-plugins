import type { FormState } from "payload";

export const ROWS_SETTLE_TIME_LIMIT_MS = 4000;

export const ROWS_SETTLE_CHECK_MS = 20;

export const holdsALoadingRow = (formState: FormState): boolean =>
  Object.values(formState).some((field) => field.rows?.some((row) => row.isLoading === true));

const waitFor = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export type SettlingForm = {
  readFormState(): FormState;
  isSaving(): boolean;
};

export const isSettling = ({ isSaving, readFormState }: SettlingForm): boolean =>
  isSaving() || holdsALoadingRow(readFormState());

export const haveRowsSettled = async (form: SettlingForm): Promise<boolean> => {
  const startedAt = Date.now();
  while (isSettling(form)) {
    if (Date.now() - startedAt >= ROWS_SETTLE_TIME_LIMIT_MS) return false;
    await waitFor(ROWS_SETTLE_CHECK_MS);
  }
  return true;
};

export type WriteOnceSettled = (form: SettlingForm, write: () => void, refuse: () => void) => void;

export function createWritesOfASettledForm(): WriteOnceSettled {
  let waiting: Promise<void> | null = null;

  const writeInTurn = async (
    earlier: Promise<void> | null,
    form: SettlingForm,
    write: () => void,
    refuse: () => void
  ) => {
    await earlier;
    if (await haveRowsSettled(form)) write();
    else refuse();
  };

  const forgetOnceWritten = async (inTurn: Promise<void>) => {
    await inTurn;
    if (waiting === inTurn) waiting = null;
  };

  return (form, write, refuse) => {
    if (!waiting && !holdsALoadingRow(form.readFormState())) {
      write();
      return;
    }
    const inTurn = writeInTurn(waiting, form, write, refuse);
    waiting = inTurn;
    void forgetOnceWritten(inTurn);
  };
}

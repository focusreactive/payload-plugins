import type { FormState } from "payload";

export const ROW_OPERATION_TIME_LIMIT_MS = 3500;

export const ROW_ANSWER_TOLD_WITHIN_MS = 4500;

export const ROW_ADD_TIME_LIMIT_MS = 8000;

export const ROW_ADD_ANSWER_TOLD_WITHIN_MS = 9000;

export const FORM_RENDER_TIME_LIMIT_MS = 1000;

export const ROWS_SETTLE_CHECK_MS = 20;

export type Deadline = { at: number };

export const deadlineIn = (ms: number, from: number = Date.now()): Deadline => ({ at: from + ms });

export const isPast = ({ at }: Deadline): boolean => Date.now() >= at;

export const holdsALoadingRow = (formState: FormState): boolean =>
  Object.values(formState).some((field) => field.rows?.some((row) => row.isLoading === true));

const waitFor = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export type UntilRendered = (withinMs: number) => Promise<void>;

export type SettlingForm = {
  readFormState(): FormState;
  isSaving(): boolean;
  untilRendered?: UntilRendered;
};

export const isSettling = ({ isSaving, readFormState }: SettlingForm): boolean =>
  isSaving() || holdsALoadingRow(readFormState());

export const haveRowsSettled = async (form: SettlingForm, deadline: Deadline): Promise<boolean> => {
  const { untilRendered = waitFor } = form;
  while (isSettling(form)) {
    if (isPast(deadline)) return false;
    await untilRendered(ROWS_SETTLE_CHECK_MS);
  }
  return !isPast(deadline);
};

export const hasFormRendered = async (
  readFormState: () => FormState,
  before: FormState,
  untilRendered: UntilRendered = () => waitFor(ROWS_SETTLE_CHECK_MS)
): Promise<boolean> => {
  const deadline = deadlineIn(FORM_RENDER_TIME_LIMIT_MS);
  while (readFormState() === before) {
    if (isPast(deadline)) return false;
    await untilRendered(ROWS_SETTLE_CHECK_MS);
  }
  return true;
};

export const TIMED_OUT = Symbol("timed out");

export const withinDeadline = async <Result>(
  start: (signal: AbortSignal) => Promise<Result>,
  { at }: Deadline
): Promise<Result | typeof TIMED_OUT> => {
  const controller = new AbortController();
  let giveUp: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<typeof TIMED_OUT>((resolve) => {
    giveUp = setTimeout(resolve, Math.max(at - Date.now(), 0), TIMED_OUT);
  });
  try {
    const result = await Promise.race([start(controller.signal), timedOut]);
    if (result === TIMED_OUT) controller.abort();
    return result;
  } finally {
    clearTimeout(giveUp);
  }
};

export type FormTurns = {
  isIdle(): boolean;
  inTurn<Result>(run: () => Promise<Result>): Promise<Result>;
  rendered(): void;
  untilRendered: UntilRendered;
};

const turnsOfForms = new WeakMap<object, FormTurns>();

const endOf = (): { ended: Promise<void>; end(): void } => {
  const turn = { end: (): void => undefined };
  const ended = new Promise<void>((resolve) => {
    turn.end = resolve;
  });
  return { end: () => turn.end(), ended };
};

const createFormTurns = (): FormTurns => {
  let last: Promise<void> = Promise.resolve();
  let waiting = 0;
  let toldOfTheNextRender: (() => void)[] = [];

  return {
    rendered() {
      const told = toldOfTheNextRender;
      toldOfTheNextRender = [];
      for (const tell of told) tell();
    },
    untilRendered(withinMs) {
      const waited = endOf();
      const giveUp = setTimeout(waited.end, withinMs);
      toldOfTheNextRender.push(() => {
        clearTimeout(giveUp);
        waited.end();
      });
      return waited.ended;
    },
    async inTurn(run) {
      const earlier = last;
      const { end, ended } = endOf();
      last = ended;
      waiting += 1;
      try {
        await earlier;
        return await run();
      } finally {
        waiting -= 1;
        end();
      }
    },
    isIdle: () => waiting === 0,
  };
};

export const formTurnsOf = (form: object): FormTurns => {
  const known = turnsOfForms.get(form);
  if (known) return known;
  const turns = createFormTurns();
  turnsOfForms.set(form, turns);
  return turns;
};

export type WriteInTurn = (write: () => boolean, refuse: () => void) => void;

export const writesInTurnOf =
  (turns: FormTurns, readFormState: () => FormState): WriteInTurn =>
  (write, refuse) => {
    const writeAndWait = async () => {
      const before = readFormState();
      if (write()) await hasFormRendered(readFormState, before, turns.untilRendered);
    };
    if (turns.isIdle() && !holdsALoadingRow(readFormState())) {
      const before = readFormState();
      const isYetToRender = write() && readFormState() === before;
      if (isYetToRender) {
        void turns.inTurn(() => hasFormRendered(readFormState, before, turns.untilRendered));
      }
      return;
    }
    void turns.inTurn(async () => {
      const loaded = await haveRowsSettled(
        { isSaving: () => false, readFormState, untilRendered: turns.untilRendered },
        deadlineIn(ROW_OPERATION_TIME_LIMIT_MS)
      );
      if (loaded) await writeAndWait();
      else refuse();
    });
  };

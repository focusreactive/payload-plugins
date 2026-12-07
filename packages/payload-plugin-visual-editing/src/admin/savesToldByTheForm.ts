export const SAVE_TOLD_KEPT_MS = 10_000;

export type SavesToldByTheForm = {
  remember(address: string): void;
  takeOne(address: string): boolean;
};

export function createSavesToldByTheForm(now: () => number = Date.now): SavesToldByTheForm {
  const told = new Map<string, number[]>();

  const recentOf = (address: string): number[] =>
    (told.get(address) ?? []).filter((at) => now() - at < SAVE_TOLD_KEPT_MS);

  return {
    remember(address) {
      told.set(address, [...recentOf(address), now()]);
    },
    takeOne(address) {
      const [taken, ...rest] = recentOf(address);
      if (rest.length > 0) told.set(address, rest);
      else told.delete(address);
      return taken !== undefined;
    },
  };
}

export const savesToldByTheForm = createSavesToldByTheForm();

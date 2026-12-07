export const serialQueue = () => {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(run: () => Promise<T>): Promise<T> => {
    const previous = tail;
    const result = (async () => {
      try {
        await previous;
      } catch {
        // The previous task's caller handles its failure; this task runs regardless.
      }
      return await run();
    })();
    tail = result;
    return result;
  };
};

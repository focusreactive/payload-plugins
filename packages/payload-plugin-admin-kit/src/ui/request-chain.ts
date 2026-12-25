import { SETTINGS_REQUEST_MS } from "../constants";

export const requestChain = () => {
  let last: Promise<unknown> = Promise.resolve();

  return async <T>(endpoint: string, intent?: object): Promise<T> => {
    const previous = last;
    const answer = (async () => {
      await previous;
      const response = await fetch(endpoint, {
        credentials: "include",
        signal: AbortSignal.timeout(SETTINGS_REQUEST_MS),
        ...(intent && {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(intent),
        }),
      });
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      return (await response.json()) as T;
    })();
    last = (async () => {
      try {
        await answer;
      } catch {
        return;
      }
    })();
    return answer;
  };
};

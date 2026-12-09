import type { VeDocument } from "../../shared/protocol.js";

export type AutosaveWatch = {
  document(): VeDocument | null;
  started(): void;
  ended(isSaved: boolean): void;
  held?(): Promise<Response | null> | null;
};

type Watched = { original: typeof fetch; watches: Set<AutosaveWatch> };

const AUTOSAVE_PARAM = "autosave";

const GLOBALS_SEGMENT = "globals";

const watchedWindows = new WeakMap<Window, Watched>();

const urlOf = (input: RequestInfo | URL, win: Window): URL | null => {
  const href = input instanceof Request ? input.url : String(input);
  try {
    return new URL(href, win.location.href);
  } catch {
    return null;
  }
};

const isAutosaveOf = (url: URL, { collectionSlug, docId, kind }: VeDocument): boolean => {
  if (url.searchParams.get(AUTOSAVE_PARAM) !== "true") return false;
  const ending =
    kind === "global" ? `/${GLOBALS_SEGMENT}/${collectionSlug}` : `/${collectionSlug}/${docId}`;
  return url.pathname.endsWith(ending);
};

const watchedFetch =
  (win: Window, { original, watches }: Watched): typeof fetch =>
  async (input, init) => {
    const url = urlOf(input, win);
    const watching = [...watches].filter((watch) => {
      const document = watch.document();
      return url !== null && document !== null && isAutosaveOf(url, document);
    });
    for (const watch of watching) watch.started();
    try {
      const answers = await Promise.all(watching.map((watch) => watch.held?.() ?? null));
      const answered = answers.find((answer) => answer !== null);
      const response = answered ?? (await original.call(win, input, init));
      for (const watch of watching) watch.ended(response.ok);
      return response;
    } catch (error) {
      for (const watch of watching) watch.ended(false);
      throw error;
    }
  };

export function watchAutosaves(win: Window, watch: AutosaveWatch): () => void {
  const known = watchedWindows.get(win);
  const watched = known ?? { original: win.fetch, watches: new Set<AutosaveWatch>() };
  if (!known) {
    watchedWindows.set(win, watched);
    win.fetch = watchedFetch(win, watched);
  }
  watched.watches.add(watch);
  return () => {
    watched.watches.delete(watch);
    if (watched.watches.size > 0) return;
    win.fetch = watched.original;
    watchedWindows.delete(win);
  };
}

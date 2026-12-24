import type {
  SystemPromptContext,
  TranslationLifecycleCallbacks,
  TranslationProvider,
} from "@focus-reactive/payload-plugin-translator";
import type { TranslationRequest } from "@focus-reactive/payload-plugin-translator/provider";
import type { AuthorisedWork, TaskRunner } from "@focus-reactive/payload-plugin-translator/runner";

declare const readFromTheCms: (collection: string, id: string) => Promise<string>;
declare const readTheGlobal: (slug: string) => Promise<string>;

export const aRunnerNarrowsOnTheKind = (work: AuthorisedWork): string => {
  return work.document.kind === "global" ? work.document.global : work.document.collection;
};

export const aLifecycleCallbackNarrowsBeforeReadingTheCollection: TranslationLifecycleCallbacks = {
  onCompleted: async (task) => {
    if (task.kind === "collection") await readFromTheCms(task.collection, task.id);
    else await readTheGlobal(task.global);
  },
};

export const aPromptBuilderNarrows = async (context: SystemPromptContext): Promise<string> => {
  const { document } = context;
  if (document.kind === "global") return readTheGlobal(document.global);
  return readFromTheCms(document.collection, document.id);
};

export const aProviderNarrows: TranslationProvider = {
  translate: async (_input, request: TranslationRequest) => {
    if (request.document.kind === "collection") {
      await readFromTheCms(request.document.collection, request.document.id);
    }
    return {};
  },
};

export const aBuilderThatNeverNarrowedNoLongerCompiles = (context: SystemPromptContext) => {
  // @ts-expect-error a global has no collection: narrow on `kind` first
  return readFromTheCms(context.document.collection, "1");
};

export const aRunnerTypeStillTakesAuthorisedWork: Pick<TaskRunner, "enqueue"> = {
  enqueue: async (tasks) => tasks.map((work) => ({ work, handle: aRunnerNarrowsOnTheKind(work) })),
};

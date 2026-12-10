// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryTranslationRepository } from "../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture.js";
import type { Actor } from "../../../entities/translation/__tests__/stub-world/model/StubWorld.js";
import { SCENARIOS } from "../../../entities/translation/__tests__/stub-world/scenarios/index.js";
import { TranslationRepositoryProvider } from "../../../entities/translation/index.js";
import { TranslateKitConfigProvider } from "../../../shared/config/index.js";
import TranslateDocument from "../../../widgets/translate-document/ui/TranslateDocument.js";
import {
  DOCUMENT,
  EVERY_ABILITY,
} from "../../../widgets/translate-document/ui/__tests__/panel.fixture.js";
import { useRefreshOnSignIn } from "../useRefreshOnSignIn.js";

type SignedIn = { id: string } | null;

const auth = vi.hoisted(() => ({ user: null as SignedIn }));

vi.mock("@payloadcms/ui", () => ({
  useAuth: () => ({ user: auth.user }),
  useDocumentInfo: () => ({ lastUpdateTime: 0 }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
afterEach(cleanup);

const USER_7: Actor = { name: "user-7", manageJobs: false, mayUpdate: true };
const USER_12: Actor = { name: "user-12", manageJobs: false, mayUpdate: true };

const rules = {
  ...SCENARIOS.empty,
  holdsRuns: true,
  actor: USER_7,
  seed: () => ({
    contents: { de: { kind: "empty" as const } },
    run: { status: "failed" as const, locales: ["de"], requester: USER_7.name },
  }),
};

const session = () => {
  const repository = new InMemoryTranslationRepository(
    [DOCUMENT],
    { source: "en", targets: ["de"] },
    rules
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Tree = ({ showPanel }: { showPanel: boolean }) => {
    useRefreshOnSignIn(client);
    return (
      <TranslateKitConfigProvider
        config={{
          basePath: "/translator",
          maxDocumentsPerRequest: 500,
          rights: { translate: true, manageJobs: false },
          abilities: EVERY_ABILITY,
          collections: {},
        }}
      >
        <TranslationRepositoryProvider repository={repository}>
          <QueryClientProvider client={client}>
            {showPanel && (
              <TranslateDocument
                collection={DOCUMENT.collection}
                id={DOCUMENT.id}
                locales={[
                  { code: "en", label: "English" },
                  { code: "de", label: "Deutsch" },
                ]}
              />
            )}
          </QueryClientProvider>
        </TranslationRepositoryProvider>
      </TranslateKitConfigProvider>
    );
  };
  const view = render(<Tree showPanel />);
  return {
    repository,
    switchTo: (user: SignedIn, actor: Actor | null, showPanel: boolean) => {
      auth.user = user;
      if (actor) repository.world.actAs(actor);
      view.rerender(<Tree showPanel={showPanel} />);
    },
  };
};

const repositoryRead = (repository: InMemoryTranslationRepository) => {
  const original = repository.getDocumentState.bind(repository);
  return vi.spyOn(repository, "getDocumentState").mockImplementation(async (document) => {
    await new Promise((resolve) => setTimeout(resolve, 80));
    return original(document);
  });
};

const openedPanel = async () => {
  fireEvent.click(await screen.findByRole("button", { name: /Open translations/u }));
  return screen.findByRole("dialog");
};

const retryButton = () => screen.queryByRole("button", { name: /^Retry/u });

describe("after a soft sign-out and a sign-in as another user", () => {
  it.each([
    ["after the sign-in has settled", true],
    ["in the render that makes the new user present", false],
  ])(
    "draws no control from the previous user's run, in a panel mounted %s",
    async (_when, settled) => {
      auth.user = { id: "7" };
      const world = session();
      await openedPanel();
      await waitFor(() => expect(retryButton()).not.toBeNull());
      world.switchTo({ id: "7" }, null, false);

      world.switchTo(null, null, false);
      if (settled) world.switchTo({ id: "12" }, USER_12, false);
      const read = repositoryRead(world.repository);
      const frames: string[] = [];
      const observer = new MutationObserver(() => {
        if (retryButton()) frames.push(document.body.innerHTML);
      });
      observer.observe(document.body, { subtree: true, childList: true });
      world.switchTo({ id: "12" }, USER_12, true);
      await openedPanel();

      await screen.findByRole("region", { name: "Translation run" });
      await new Promise((resolve) => setTimeout(resolve, 200));
      observer.disconnect();
      read.mockRestore();
      expect(frames).toStrictEqual([]);
      expect(retryButton()).toBeNull();
    }
  );

  it("keeps the previous user's run in the cache when nobody signed out", async () => {
    auth.user = { id: "7" };
    const world = session();
    await openedPanel();
    await waitFor(() => expect(retryButton()).not.toBeNull());

    world.switchTo({ id: "7" }, null, true);

    expect(retryButton()).not.toBeNull();
  });
});

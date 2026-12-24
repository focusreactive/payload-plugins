// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { hintOf } from "../../../../shared/ui/Hint/__tests__/hint.fixture";
import type { FieldTranslationResult } from "../../../../../types/wire/field-translation";
import type { Abilities, GlobalFacts } from "../../../../../types/wire/TranslateKitConfig";
import type { UserRights } from "../../../../../types/wire/UserRights.types";
import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture";
import { TranslationRepositoryProvider } from "../../../../entities/translation/index";
import { ApiRequestError } from "../../../../shared/api/errors/ApiRequestError";
import { TranslateKitConfigProvider } from "../../../../shared/config/index";
import type { DocumentInfoSlice } from "../../model/DocumentInfo.shapes";

const host = vi.hoisted(() => ({
  id: "1" as string | undefined,
  info: undefined as DocumentInfoSlice | undefined,
  locale: "es",
  value: "Festival de verano" as unknown,
  dispatch: vi.fn<(action: { type: string; value: unknown }) => void>(),
  setModified: vi.fn(),
  setProcessing: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@payloadcms/ui", () => ({
  useField: () => ({ value: host.value, path: "title" }),
  useLocale: () => ({ code: host.locale }),
  useTranslation: () => ({ i18n: { language: "en", fallbackLanguage: "en" } }),
  useDocumentInfo: () => host.info ?? { collectionSlug: "pages", id: host.id },
  useConfig: () => ({
    config: {
      localization: {
        defaultLocale: "en",
        locales: [
          { code: "en", label: "English" },
          { code: "de", label: "Deutsch" },
          { code: "es", label: "Español" },
        ],
      },
    },
  }),
  useForm: () => ({ setModified: host.setModified, setProcessing: host.setProcessing }),
  useFormFields: (select: (context: [unknown, typeof host.dispatch]) => unknown) =>
    select([{}, host.dispatch]),
  toast: { success: host.toast, error: host.toast, info: host.toast, warning: host.toast },
}));

const TranslateFieldControl = (await import("../TranslateFieldControl")).default;

// The help popover measures its arrow, and jsdom has no ResizeObserver.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

const EVERY_ABILITY: Abilities = {
  translate: true,
  cancel: true,
  runNow: true,
  staleness: true,
  translateField: true,
  listState: true,
};

const UNDO = "Undo translation of Title";
const AGAIN = "Translate Title again from English";
const TRANSLATE = "Translate Title from English into Español";
const TRANSLATING = "Translating Title into Español";

const HEADER: GlobalFacts = { autoTranslate: null, label: "Header", drafts: false };

function show({
  abilities = EVERY_ABILITY,
  rights = { translate: true, manageJobs: false },
  globals = {},
}: { abilities?: Abilities; rights?: UserRights; globals?: Record<string, GlobalFacts> } = {}) {
  const repository = new InMemoryTranslationRepository(
    [
      { kind: "collection", collection: "pages", id: "1" },
      { kind: "global", global: "header" },
    ],
    {
      source: "en",
      targets: ["de", "es"],
    }
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <TranslateKitConfigProvider
      config={{
        basePath: "/translator",
        maxDocumentsPerRequest: 500,
        abilities,
        rights,
        collections: {},
        globals,
      }}
    >
      <TranslationRepositoryProvider repository={repository}>
        <QueryClientProvider client={client}>
          <TranslateFieldControl field={{ name: "title", label: "Title" }} />
        </QueryClientProvider>
      </TranslationRepositoryProvider>
    </TranslateKitConfigProvider>
  );
  const view = render(tree());
  return { repository, container: view.container, rerender: () => view.rerender(tree()) };
}

const answering = (repository: InMemoryTranslationRepository, answer: FieldTranslationResult) => {
  return vi.spyOn(repository, "translateField").mockResolvedValue(answer);
};

type Settle = {
  resolve: (answer: FieldTranslationResult) => void;
  reject: (reason: unknown) => void;
};

const held = (repository: InMemoryTranslationRepository) => {
  const settle: Settle = { resolve: () => undefined, reject: () => undefined };
  const spy = vi.spyOn(repository, "translateField").mockReturnValue(
    new Promise<FieldTranslationResult>((resolve, reject) => {
      settle.resolve = resolve;
      settle.reject = reject;
    })
  );
  return {
    spy,
    ...settle,
    resolve: (answer: FieldTranslationResult) => settle.resolve(answer),
    reject: (reason: unknown) => settle.reject(reason),
  };
};

const notOperable = (button: HTMLElement) => {
  return button.getAttribute("aria-disabled") === "true" && !button.hasAttribute("disabled");
};

const hasIcon = (button: HTMLElement) => {
  return button.querySelector("svg") !== null;
};

const writes = () => {
  return host.dispatch.mock.calls.map(([action]) => action.value);
};

afterEach(() => {
  cleanup();
  host.id = "1";
  host.info = undefined;
  host.locale = "es";
  host.value = "Festival de verano";
  vi.clearAllMocks();
});

describe("the field control", () => {
  it("writes the translation into the form, then offers Undo and Again", async () => {
    const { repository } = show();
    const translate = answering(repository, { status: "translated", value: "[es] Summer" });

    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));

    await screen.findByRole("button", { name: UNDO });
    expect(hasIcon(screen.getByRole("button", { name: AGAIN }))).toBe(true);
    expect(translate).toHaveBeenCalledWith(
      { kind: "collection", collection: "pages", id: "1" },
      { field_path: "title", target_lng: "es" }
    );
    expect(host.dispatch).toHaveBeenCalledWith({
      type: "UPDATE",
      path: "title",
      value: "[es] Summer",
      initialValue: "[es] Summer",
    });
    expect(host.setModified).toHaveBeenCalledWith(true);
    expect(host.setProcessing.mock.calls).toEqual([[true], [false]]);
    expect(host.toast).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: AGAIN }));
    await waitFor(() => expect(translate).toHaveBeenCalledTimes(2));
    expect(translate.mock.calls[1]?.[1]).not.toHaveProperty("source_lng");

    fireEvent.click(await screen.findByRole("button", { name: UNDO }));
    expect(writes().at(-1)).toBe("Festival de verano");
    expect(screen.getByRole("button", { name: TRANSLATE })).toBeTruthy();
  });

  it("reads the direction in codes and names the field and both locales", async () => {
    show();

    const button = screen.getByRole("button", { name: TRANSLATE });

    expect(button.textContent).toBe("EN → ES");
    expect(await hintOf(button)).toBe(TRANSLATE);
    expect(hasIcon(button)).toBe(true);
  });

  it("is busy while the provider is asked, in the same button, and sends one request", async () => {
    const { repository } = show();
    const answer = held(repository);
    const button = screen.getByRole("button", { name: TRANSLATE });
    button.focus();

    fireEvent.click(button);
    const busy = await screen.findByRole("button", { name: TRANSLATING });
    await waitFor(() => expect(hasIcon(busy)).toBe(false));
    fireEvent.click(busy);

    expect(busy).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(notOperable(busy)).toBe(true);
    expect(hasIcon(busy)).toBe(false);
    expect(busy.textContent).toBe("EN → ES");
    expect(screen.getAllByRole("button")).toEqual([busy]);
    expect(answer.spy).toHaveBeenCalledTimes(1);
    expect(host.setProcessing).toHaveBeenCalledWith(true);
  });

  it("says it could not translate, inline, and tries again", async () => {
    const { repository } = show();
    const translate = vi
      .spyOn(repository, "translateField")
      .mockRejectedValue(new ApiRequestError("timeout", "The provider did not answer"));

    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn’t translate");
    expect(await hintOf(alert)).toBe("The provider did not answer");
    expect(host.dispatch).not.toHaveBeenCalled();
    expect(host.toast).not.toHaveBeenCalled();

    const tryAgain = screen.getByRole("button", { name: "Try again" });
    expect(hasIcon(tryAgain)).toBe(true);
    fireEvent.click(tryAgain);
    await waitFor(() => expect(translate).toHaveBeenCalledTimes(2));
  });

  it("shows a noop answer's notice inline, not as a toast", async () => {
    show();

    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));

    expect((await screen.findByRole("status")).textContent).toBe("The fake does not translate.");
    expect(host.toast).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: TRANSLATE })).toBeTruthy();
  });

  it("is not shown on a document that has never been saved", () => {
    host.id = undefined;
    const { repository, container } = show();
    const translate = vi.spyOn(repository, "translateField");

    expect(container.textContent).toBe("");
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(translate).not.toHaveBeenCalled();
  });

  it("shows the server's hint as text in the button's place once the block has no pair", async () => {
    const { repository, rerender } = show();
    answering(repository, {
      status: "noop",
      notice: { level: "warning", reason: "unpaired-row", message: "This block is a copy." },
    });

    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));

    expect((await screen.findByRole("status")).textContent).toBe("This block is a copy.");
    expect(screen.queryAllByRole("button")).toEqual([]);

    host.locale = "de";
    rerender();

    const ready = screen.getByRole("button", { name: "Translate Title from English into Deutsch" });
    expect(ready.textContent).toBe("EN → DE");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("translates from the original only, with no other source to choose", async () => {
    const { repository } = show();
    const translate = answering(repository, { status: "translated", value: "[es] Summer" });

    expect(screen.queryByRole("button", { name: "Choose another source locale" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));

    await waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
    expect(translate.mock.calls[0]?.[1]).not.toHaveProperty("source_lng");
  });

  it("offers nothing on the original locale itself", () => {
    host.locale = "en";

    const { container } = show();

    expect(container.innerHTML).toBe("");
  });

  it("renders nothing without the ability", () => {
    const { container } = show({ abilities: { ...EVERY_ABILITY, translateField: false } });

    expect(container.innerHTML).toBe("");
  });

  it("renders nothing for a user who does not hold the right to translate", () => {
    const { container } = show({ rights: { translate: false, manageJobs: true } });

    expect(container.innerHTML).toBe("");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is drawn for a user who holds the right to translate, whatever their right over jobs", () => {
    show({ rights: { translate: true, manageJobs: false } });

    expect(screen.getByRole("button", { name: TRANSLATE })).not.toBeNull();
  });
});

describe("a field translation and a locale switch", () => {
  it("writes nothing when the answer arrives after the switch, and shows Translate for the new locale", async () => {
    const { repository, rerender } = show();
    const answer = held(repository);
    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));
    await screen.findByRole("button", { name: TRANSLATING });

    host.locale = "de";
    rerender();
    await act(async () => answer.resolve({ status: "translated", value: "[es] Summer" }));

    expect(host.dispatch).not.toHaveBeenCalled();
    expect(host.setModified).not.toHaveBeenCalledWith(true);
    expect(host.setProcessing.mock.calls.at(-1)).toEqual([false]);
    const ready = screen.getByRole("button", { name: "Translate Title from English into Deutsch" });
    expect(ready.textContent).toBe("EN → DE");
    expect(screen.queryByRole("button", { name: UNDO })).toBeNull();
    expect(screen.queryByRole("button", { name: AGAIN })).toBeNull();

    host.locale = "es";
    rerender();
    expect(screen.getByRole("button", { name: TRANSLATE })).toBeTruthy();
    expect(screen.queryByRole("button", { name: UNDO })).toBeNull();
  });

  it("leaves no failure behind when the request fails after the switch", async () => {
    const { repository, rerender } = show();
    const answer = held(repository);
    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));
    await screen.findByRole("button", { name: TRANSLATING });

    host.locale = "de";
    rerender();
    await act(async () => answer.reject(new Error("provider down")));

    expect(screen.queryByText("Couldn’t translate")).toBeNull();
    host.locale = "es";
    rerender();
    expect(screen.queryByText("Couldn’t translate")).toBeNull();
    expect(screen.getByRole("button", { name: TRANSLATE })).toBeTruthy();
  });

  it("leaves a newer translation in the new locale busy when the old answer arrives", async () => {
    const { repository, rerender } = show();
    const first = held(repository);
    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));
    await screen.findByRole("button", { name: TRANSLATING });

    host.locale = "de";
    rerender();
    held(repository);
    fireEvent.click(
      screen.getByRole("button", { name: "Translate Title from English into Deutsch" })
    );
    await screen.findByRole("button", { name: "Translating Title into Deutsch" });
    await act(async () => first.resolve({ status: "translated", value: "[es] Summer" }));

    expect(
      screen
        .getByRole("button", { name: "Translating Title into Deutsch" })
        .getAttribute("aria-busy")
    ).toBe("true");
    expect(host.setProcessing.mock.calls.at(-1)).toEqual([true]);
    expect(host.dispatch).not.toHaveBeenCalled();
  });

  it("drops Undo and Again when the editor switches after a translation", async () => {
    const { repository, rerender } = show();
    answering(repository, { status: "translated", value: "[es] Summer" });
    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));
    await screen.findByRole("button", { name: UNDO });
    const written = host.dispatch.mock.calls.length;

    host.locale = "de";
    rerender();

    expect(screen.queryByRole("button", { name: UNDO })).toBeNull();
    expect(screen.queryByRole("button", { name: AGAIN })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Translate Title from English into Deutsch" }).textContent
    ).toBe("EN → DE");
    expect(host.dispatch.mock.calls.length).toBe(written);
  });
});

const everyWord = (container: HTMLElement) => {
  const named = [...container.querySelectorAll("[aria-label],[title]")].flatMap((node) => [
    node.getAttribute("aria-label") ?? "",
    node.getAttribute("title") ?? "",
  ]);
  return [container.textContent ?? "", ...named].join(" ");
};

describe("the field control's words", () => {
  const FORBIDDEN = /\b(lists?|arrays?|links?|linked|source locales?)\b/iu;

  it("says nothing of lists, arrays, links or the source locale in any state", async () => {
    host.id = undefined;
    const unsaved = show();
    expect(everyWord(unsaved.container)).not.toMatch(FORBIDDEN);
    cleanup();

    host.id = "1";
    const { repository, container } = show();
    expect(everyWord(container)).not.toMatch(FORBIDDEN);
    const answer = held(repository);
    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));
    await screen.findByRole("button", { name: TRANSLATING });
    expect(everyWord(container)).not.toMatch(FORBIDDEN);
    await act(async () => answer.resolve({ status: "translated", value: "[es] Summer" }));
    expect(everyWord(container)).not.toMatch(FORBIDDEN);
  });
});

describe("the field control on a global", () => {
  const SAVED_HEADER: DocumentInfoSlice = { globalSlug: "header", data: { id: 1 } };

  it("writes the translation into the form only, asking the global's route, and Undo restores the value", async () => {
    host.info = SAVED_HEADER;
    const { repository } = show({ globals: { header: HEADER } });
    const translate = answering(repository, { status: "translated", value: "[es] Summer" });

    fireEvent.click(screen.getByRole("button", { name: TRANSLATE }));

    await screen.findByRole("button", { name: UNDO });
    expect(translate).toHaveBeenCalledWith(
      { kind: "global", global: "header" },
      { field_path: "title", target_lng: "es" }
    );
    expect(host.dispatch).toHaveBeenCalledWith({
      type: "UPDATE",
      path: "title",
      value: "[es] Summer",
      initialValue: "[es] Summer",
    });
    expect(host.setModified).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: UNDO }));
    expect(writes().at(-1)).toBe("Festival de verano");
  });

  it.each([
    ["a global never saved", { globalSlug: "header", data: {} }, { header: HEADER }],
    ["a global without data", { globalSlug: "header" }, { header: HEADER }],
    ["a global the plugin does not list", SAVED_HEADER, {}],
  ] as const)("renders nothing for %s", (_, info, globals) => {
    host.info = info;

    const { container } = show({ globals });

    expect(container.firstChild).toBeNull();
  });

  it("renders nothing in the original locale", () => {
    host.info = SAVED_HEADER;
    host.locale = "en";

    const { container } = show({ globals: { header: HEADER } });

    expect(container.firstChild).toBeNull();
  });

  it("renders nothing when the ability is off", () => {
    host.info = SAVED_HEADER;

    const { container } = show({
      abilities: { ...EVERY_ABILITY, translateField: false },
      globals: { header: HEADER },
    });

    expect(container.firstChild).toBeNull();
  });

  it("does not look at the list of globals for a collection document", () => {
    show({ globals: {} });

    expect(screen.getByRole("button", { name: TRANSLATE })).toBeTruthy();
  });
});

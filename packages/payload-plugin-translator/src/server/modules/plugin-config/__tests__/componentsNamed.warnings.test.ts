import { afterEach, describe, expect, it, vi } from "vitest";
import type { Config, Endpoint, Payload } from "payload";

import { translateDocumentControl } from "../../../../composition/components/index.js";
import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";
import type { TranslationModule } from "../TranslationModule.interface.js";
import { boot, everyoneInDocuments } from "./bootWith.js";
import { RIGHT, component } from "./componentFixtures.js";

const NAMED = "beforeDocumentControls /components/ExportButton";

const handWritten = (needs: string[]) =>
  component(
    (ctx) =>
      ctx.addSlot({
        slot: "beforeDocumentControls",
        component: { path: "/components/ExportButton" },
        right: RIGHT,
      }),
    needs
  );

const host = (path: string): Endpoint =>
  ({ method: "post", path, handler: vi.fn() }) as unknown as Endpoint;

const warnings = (spy: ReturnType<typeof vi.spyOn>): string[] =>
  spy.mock.calls.map(([message]) => String(message));

afterEach(() => vi.restoreAllMocks());

describe("a host endpoint that covers a plugin route names the components that need the module", () => {
  it("names a hand-written component and a built-in one", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await boot({
      components: [handWritten(["translator:document-translation"]), translateDocumentControl()],
      host: { endpoints: [host("/translator/enqueue")] },
    });

    const [message] = warnings(warn).filter((line) => line.includes("/translator/enqueue"));
    expect(message).toContain(NAMED);
    expect(message).toContain("beforeDocumentControls");
  });

  it("names none for a route whose owner no component needs", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await boot({
      components: [handWritten(["translator:document-translation"])],
      host: { endpoints: [host("/translator/field")] },
    });

    const [message] = warnings(warn).filter((line) => line.includes("/translator/field"));
    expect(message).toBeDefined();
    expect(message).not.toContain(NAMED);
  });

  it("keeps the slot of a component whose module lost a route, and says so", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const config = await boot({
      components: [handWritten(["translator:document-translation"])],
      host: { endpoints: [host("/translator/enqueue")] },
    });

    const posts = (config.collections ?? [])[0] as { admin?: { components?: object } };
    expect(JSON.stringify(Object.keys(posts.admin?.components ?? {}))).toContain("edit");
  });
});

const moduleNamed = (name: string): TranslationModule => ({
  name,
  rights: { read: () => true },
  setup: (ctx) =>
    ctx.addRoute({
      method: "get",
      path: "/export",
      right: { module: name, right: "read" },
      handler: async () => Response.json({}),
    }),
});

const payloadWith = (slugs: string[]) => {
  const logger = { error: vi.fn(), warn: vi.fn() };
  const payload = {
    collections: Object.fromEntries(slugs.map((slug) => [slug, {}])),
    logger,
  } as unknown as Payload;
  return { payload, logger };
};

const messages = (logger: { error: ReturnType<typeof vi.fn> }): string[] =>
  logger.error.mock.calls.map(([message]) => String(message));

describe("the cut-off error names the components that need the owning module", () => {
  it("at onInit, for a collection another plugin added after the config", async () => {
    const config = await boot({
      components: [handWritten(["translator:document-translation"])],
    });
    const { payload, logger } = payloadWith(["posts", "translator"]);

    await (config as Config).onInit?.(payload);

    expect(messages(logger)[0]).toContain(NAMED);
  });

  it("names none when no component needs the module that lost its routes", async () => {
    const config = await boot({
      modules: [documentTranslation({ access: everyoneInDocuments }), fieldTranslation()],
      components: [handWritten(["translator:field-translation"])],
    });
    const { payload, logger } = payloadWith(["posts", "enqueue"]);

    await (config as Config).onInit?.(payload);

    expect(messages(logger)[0]).not.toContain(NAMED);
  });

  it("names a component of a host module under an empty basePath", async () => {
    const config = await boot({
      basePath: "",
      modules: [moduleNamed("audit")],
      components: [handWritten(["audit"])],
    });
    const { payload, logger } = payloadWith(["posts", "audit"]);

    await (config as Config).onInit?.(payload);

    expect(messages(logger)[0]).toContain(NAMED);
  });

  it("is also in the error thrown at config time", async () => {
    const attempt = boot({
      basePath: "",
      modules: [moduleNamed("audit")],
      components: [handWritten(["audit"])],
      host: { collections: [{ slug: "audit", fields: [] }] } as never,
    });

    await expect(attempt).rejects.toThrow(NAMED);
  });
});

import { describe, expect, it, vi } from "vitest";
import type { PayloadRequest } from "payload";

import { documentTranslation } from "../../../../composition/modules/index.js";
import type { DocumentTranslationAccess } from "../../../../types/DocumentTranslationAccess.types.js";
import { TranslatorConfigError } from "../../../../core/errors/index.js";

import { boot, everyone, find, requestBy } from "./bootWith.js";
import { RIGHT, bootComponents, component, listSlot } from "./componentFixtures.js";

type Checks = Record<
  "mayPublish" | "mayTranslateInBulk" | "mayManageJobs",
  (req: PayloadRequest) => Promise<boolean>
>;

const given = vi.hoisted(() => ({ checks: undefined as unknown }));

vi.mock("../../../features/createTranslationRoutes.js", async (importOriginal) => {
  const real =
    await importOriginal<typeof import("../../../features/createTranslationRoutes.js")>();
  return {
    ...real,
    createTranslationRoutes: (args: Parameters<typeof real.createTranslationRoutes>[0]) => {
      given.checks = args.checks;
      return real.createTranslationRoutes(args);
    },
  };
});

const ed = requestBy({ id: "ed", collection: "users", _strategy: "local-jwt" });

const granting = (answer: boolean) => vi.fn().mockReturnValue(answer);

const gatesOf = (answers: Record<keyof DocumentTranslationAccess, boolean>) => ({
  translateInBulk: granting(answers.translateInBulk),
  publish: granting(answers.publish),
  manageJobs: granting(answers.manageJobs),
});

const allow = { translateInBulk: true, publish: true, manageJobs: true };

const quiet = () => vi.spyOn(console, "error").mockImplementation(() => undefined);

describe("the three rights are asked of the gates the host gave the module", () => {
  it("answers 403 on enqueue-list when the module's translateInBulk refuses, whatever translate says", async () => {
    const translate = granting(true);
    const documentAccess = gatesOf({ ...allow, translateInBulk: false });
    const config = await boot({ access: { translate }, documentAccess });

    const response = await find(config, "post", "/translator/enqueue-list")!.handler(ed);

    expect(response.status).toBe(403);
    expect(documentAccess.translateInBulk).toHaveBeenCalledTimes(1);
    expect(translate).not.toHaveBeenCalled();
  });

  it("answers 403 on enqueue-list when only translate is granted, and does not refuse a state read", async () => {
    quiet();
    const translate = granting(true);
    const documentAccess = gatesOf({ translateInBulk: false, publish: false, manageJobs: false });
    const config = await boot({ access: { translate }, documentAccess });
    const stateRead = find(config, "get", "/translator/list-state/:collection_slug")!;

    const bulk = await find(config, "post", "/translator/enqueue-list")!.handler(ed);
    const read = await stateRead.handler({
      ...ed,
      routeParams: { collection_slug: "posts" },
    } as PayloadRequest);

    expect(bulk.status).toBe(403);
    expect(read.status).not.toBe(403);
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it("does not refuse a translate route because the module's translateInBulk refuses", async () => {
    quiet();
    const documentAccess = gatesOf({ ...allow, translateInBulk: false });
    const config = await boot({ documentAccess });

    const response = await find(config, "get", "/translator/list-state/:collection_slug")!.handler({
      ...ed,
      routeParams: { collection_slug: "posts" },
    } as PayloadRequest);

    expect(response.status).not.toBe(403);
  });

  it("hands each in-handler check the gate the host gave the module, once per ask", async () => {
    const documentAccess = gatesOf({ translateInBulk: true, publish: false, manageJobs: true });
    await boot({ documentAccess });
    const checks = given.checks as Checks;

    expect(await checks.mayPublish(ed)).toBe(false);
    expect(await checks.mayManageJobs(ed)).toBe(true);
    expect(await checks.mayTranslateInBulk(ed)).toBe(true);

    expect(documentAccess.publish).toHaveBeenCalledTimes(1);
    expect(documentAccess.manageJobs).toHaveBeenCalledTimes(1);
    expect(documentAccess.translateInBulk).toHaveBeenCalledTimes(1);
  });

  it("calls each gate with the request and the channel and nothing else", async () => {
    const documentAccess = gatesOf(allow);
    await boot({ documentAccess });
    const checks = given.checks as Checks;

    await checks.mayPublish(ed);
    await checks.mayManageJobs(ed);

    for (const gate of [documentAccess.publish, documentAccess.manageJobs]) {
      expect(Object.keys(gate.mock.calls[0]![0]).sort()).toEqual(["channel", "req"]);
      expect(gate.mock.calls[0]![0].channel).toBe("session");
    }
  });

  it("refuses when a gate of the module throws", async () => {
    const documentAccess = {
      ...gatesOf(allow),
      translateInBulk: vi.fn().mockRejectedValue(new Error("boom")),
    };
    quiet();
    const config = await boot({ documentAccess });

    const response = await find(config, "post", "/translator/enqueue-list")!.handler(ed);

    expect(response.status).toBeGreaterThanOrEqual(403);
  });
});

describe("a stale plugin-level key is never read", () => {
  it("answers 200-or-later, not 403, on enqueue-list when only the plugin-level translateInBulk refuses", async () => {
    quiet();
    const stale = {
      ...everyone,
      translateInBulk: () => false,
      publish: () => false,
      manageJobs: () => false,
    };
    const config = await boot({ access: stale, documentAccess: gatesOf(allow) });

    const response = await find(config, "post", "/translator/enqueue-list")!.handler(ed);

    expect(response.status).not.toBe(403);
  });
});

const DOCUMENT_TRANSLATION = "translator:document-translation";

const askingFor = (right: string) =>
  component((ctx) =>
    ctx.addSlot({
      slot: "beforeListTable",
      component: { path: "/components/ExportButton", exportName: "ExportButton" },
      right: { module: DOCUMENT_TRANSLATION, right },
    })
  );

describe("the built-in's rights hold the guards a hand-written module's do", () => {
  it("refuses a reference to a right the built-in does not answer, naming it", async () => {
    await expect(bootComponents([askingFor("nothing")])).rejects.toThrow(/nothing/u);
  });

  it.each(["constructor", "__proto__", "toString"])(
    "finds nothing under the name %s",
    async (name) => {
      await expect(bootComponents([askingFor(name)])).rejects.toThrow(TranslatorConfigError);
    }
  );

  it("resolves each right the module holds to the very function the host passed", async () => {
    const documentAccess = gatesOf(allow);
    for (const right of ["translateInBulk", "publish", "manageJobs"] as const) {
      const { posts } = await bootComponents([askingFor(right)], { documentAccess });

      expect(listSlot(posts)[0]?.serverProps.gate).toBe(documentAccess[right]);
    }
  });

  it("holds the plugin's translate for a reference to translate", async () => {
    const translate = granting(true);
    const { posts } = await bootComponents(
      [
        component((ctx) =>
          ctx.addSlot({ slot: "beforeListTable", component: { path: "/c" }, right: RIGHT })
        ),
      ],
      { access: { translate } }
    );

    expect(listSlot(posts)[0]?.serverProps.gate).toBe(translate);
  });

  it("ignores a gate the host replaced on its object after the call", async () => {
    const documentAccess = gatesOf(allow);
    const first = documentAccess.translateInBulk;
    const built = documentTranslation({ access: documentAccess });
    documentAccess.translateInBulk = granting(false);

    const { posts } = await bootComponents([askingFor("translateInBulk")], {
      modules: [built],
    });

    expect(listSlot(posts)[0]?.serverProps.gate).toBe(first);
  });

  it("freezes the rights the module carries, with exactly the three keys", () => {
    const built = documentTranslation({ access: gatesOf(allow) });

    expect(Object.isFrozen(built.rights)).toBe(true);
    expect(Object.keys(built.rights ?? {}).sort()).toEqual([
      "manageJobs",
      "publish",
      "translateInBulk",
    ]);
  });
});

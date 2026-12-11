import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { initI18n } from "@payloadcms/translations";
import { createClientConfig, type Payload, type TypedUser } from "payload";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";

const SERVER_ONLY_PROP = "marker-held-only-in-server-props";
const TARGET_PATH = "/components/MarkerHeldOnlyInServerProps";
const CELL_PATH = "/components/MarkerCellHeldOnlyInServerProps";
const WRAPPER = "client/shared/ui/GuardedTarget/GuardedTarget.server";

let ctx: TestPayload;
let payload: Payload;

beforeAll(async () => {
  ctx = await bootTestPayload({
    components: [
      {
        attach(setup) {
          setup.addSlot({
            slot: "beforeListTable",
            component: { path: TARGET_PATH },
            right: { module: "translator", right: "translate" },
            props: () => ({ secret: SERVER_ONLY_PROP }),
          });
          setup.addColumn({
            name: "marked",
            cell: { path: CELL_PATH },
            right: { module: "translator", right: "translate" },
          });
        },
      },
    ],
  });
  payload = ctx.payload;
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("what a guarded target keeps on the server", () => {
  it("is held by the server config: the slot and the column carry the wrapper, the gate and the props", () => {
    const docs = payload.config.collections.find((collection) => collection.slug === "docs");
    const entry = docs?.admin.components?.beforeListTable?.[0] as unknown as {
      path: string;
      serverProps: { gate: unknown; props: { secret: string } };
    };

    expect(entry.path).toContain(WRAPPER);
    expect(typeof entry.serverProps.gate).toBe("function");
    expect(entry.serverProps.props.secret).toBe(SERVER_ONLY_PROP);
  });

  it("reaches the browser in no part of the client config", async () => {
    const i18n = await initI18n({ config: payload.config.i18n, context: "client", language: "en" });
    const clientConfig = createClientConfig({
      config: payload.config,
      i18n,
      importMap: {},
      user: { id: 1, collection: "users" } as unknown as TypedUser,
    });

    const wire = JSON.stringify(clientConfig);

    expect(wire).toContain('"docs"');
    for (const held of [SERVER_ONLY_PROP, TARGET_PATH, CELL_PATH, WRAPPER, "serverProps"]) {
      expect(wire, `the client config carries "${held}"`).not.toContain(held);
    }
  });

  it("is in the generated import map: the wrapper and every built-in target", () => {
    const map = readFileSync(join(process.cwd(), "src/app/(payload)/admin/importMap.js"), "utf-8");

    for (const path of [
      WRAPPER,
      "client/widgets/translate-document/ui/TranslateDocument.server",
      "client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server",
      "client/widgets/translation-status-column/ui/TranslationStatusCell",
    ]) {
      expect(map).toContain(`@focus-reactive/payload-plugin-translator/${path}#default`);
    }
  });
});

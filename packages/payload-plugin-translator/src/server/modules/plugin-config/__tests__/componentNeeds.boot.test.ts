import { describe, expect, it } from "vitest";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import {
  bulkTranslationDashboard,
  translateDocumentControl,
  translationStatusColumn,
} from "../../../../composition/components/index.js";
import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";
import { RIGHT, bootComponents, component } from "./componentFixtures.js";
import { everyoneInDocuments } from "./bootWith.js";

const needing = (...names: string[]) =>
  component(
    (ctx) =>
      ctx.addSlot({
        slot: "beforeListTable",
        component: { path: "/components/ExportButton" },
        right: RIGHT,
      }),
    names
  );

describe("a component's `needs` is checked after every module and component ran", () => {
  it("refuses a name that is not a listed module, naming the component and the module", async () => {
    const attempt = bootComponents([needing("audit")], {
      modules: [documentTranslation({ access: everyoneInDocuments })],
    });

    await expect(attempt).rejects.toThrow(TranslatorConfigError);
    await expect(attempt).rejects.toThrow(/beforeListTable \/components\/ExportButton/u);
    await expect(attempt).rejects.toThrow(/"audit"/u);
  });

  it("does not depend on the order of `components`", async () => {
    const fine = needing("translator:document-translation");
    const broken = needing("audit");

    await expect(bootComponents([fine, broken])).rejects.toThrow(/"audit"/u);
    await expect(bootComponents([broken, fine])).rejects.toThrow(/"audit"/u);
  });

  it("is satisfied by listing the module", async () => {
    await expect(
      bootComponents([needing("audit")], {
        modules: [
          documentTranslation({ access: everyoneInDocuments }),
          { name: "audit", setup: () => undefined },
        ],
      })
    ).resolves.toBeDefined();
  });

  it("names a component that attached nothing by that", async () => {
    const attempt = bootComponents([component(() => undefined, ["audit"])]);

    await expect(attempt).rejects.toThrow(/a component that attached nothing/u);
  });

  it("satisfies translator:provenance only when provenance is on", async () => {
    await expect(bootComponents([needing("translator:provenance")])).rejects.toThrow(
      /translator:provenance/u
    );
    await expect(
      bootComponents([needing("translator:provenance")], { provenance: true })
    ).resolves.toBeDefined();
  });

  it("lets a component with no `needs` boot with no module listed", async () => {
    await expect(
      bootComponents([component(() => undefined)], { modules: [] })
    ).resolves.toBeDefined();
  });

  it("boots with `components: []`", async () => {
    await expect(bootComponents([])).resolves.toBeDefined();
  });

  it.each([
    ["translationStatusColumn", translationStatusColumn],
    ["translateDocumentControl", translateDocumentControl],
    ["bulkTranslationDashboard", bulkTranslationDashboard],
  ])(
    "%s refuses with only fieldTranslation listed, and boots with documentTranslation",
    async (_name, make) => {
      await expect(bootComponents([make()], { modules: [fieldTranslation()] })).rejects.toThrow(
        /translator:document-translation/u
      );
      await expect(
        bootComponents([make()], {
          modules: [documentTranslation({ access: everyoneInDocuments })],
        })
      ).resolves.toBeDefined();
    }
  );
});

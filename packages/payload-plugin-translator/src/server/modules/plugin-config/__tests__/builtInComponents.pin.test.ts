import { describe, expect, it, vi } from "vitest";

import {
  bulkTranslationDashboard,
  translateDocumentControl,
  translationStatusColumn,
} from "../../../../composition/components/index.js";
import type { ComponentContext } from "../ComponentContext.interface.js";

const PREFIX = "@focus-reactive/payload-plugin-translator/client/widgets";

const recording = () => {
  const ctx = {
    settings: { basePath: "/translator" },
    addSlot: vi.fn(),
    addColumn: vi.fn(),
  } satisfies ComponentContext;
  return ctx;
};

describe("what each built-in component asks the public context for", () => {
  it("translateDocumentControl: one slot before the document controls, behind translate", () => {
    const ctx = recording();
    const control = translateDocumentControl();

    control.attach(ctx);

    expect(control.needs).toEqual(["translator:document-translation"]);
    expect(ctx.addColumn).not.toHaveBeenCalled();
    expect(ctx.addSlot).toHaveBeenCalledTimes(1);
    const [slot] = ctx.addSlot.mock.calls[0] ?? [];
    expect(slot).toMatchObject({
      slot: "beforeDocumentControls",
      component: { path: `${PREFIX}/translate-document/ui/TranslateDocument.server` },
      right: { module: "translator", right: "translate" },
    });
    expect(slot.props({ slug: "posts" })).toEqual({ collectionSlug: "posts" });
  });

  it("bulkTranslationDashboard: one slot before the list table, behind translateInBulk, no props", () => {
    const ctx = recording();
    const dashboard = bulkTranslationDashboard();

    dashboard.attach(ctx);

    expect(dashboard.needs).toEqual(["translator:document-translation"]);
    expect(ctx.addColumn).not.toHaveBeenCalled();
    expect(ctx.addSlot).toHaveBeenCalledTimes(1);
    const [slot] = ctx.addSlot.mock.calls[0] ?? [];
    expect(slot).toEqual({
      slot: "beforeListTable",
      component: {
        path: `${PREFIX}/bulk-translation-dashboard/ui/BulkTranslationDashboard.server`,
      },
      right: { module: "translator:document-translation", right: "translateInBulk" },
    });
  });

  it("translationStatusColumn: one column named translatorStatus, behind translate", () => {
    const ctx = recording();
    const column = translationStatusColumn();

    column.attach(ctx);

    expect(column.needs).toEqual(["translator:document-translation"]);
    expect(ctx.addSlot).not.toHaveBeenCalled();
    expect(ctx.addColumn).toHaveBeenCalledTimes(1);
    expect(ctx.addColumn).toHaveBeenCalledWith({
      name: "translatorStatus",
      label: "Translations",
      cell: { path: `${PREFIX}/translation-status-column/ui/TranslationStatusCell` },
      right: { module: "translator", right: "translate" },
    });
  });
});

import type { GlobalConfig } from "payload";
import { describe, expect, it } from "vitest";

import type { ComponentSlot } from "../ComponentContext.interface.js";
import { RIGHT, bootComponents, component } from "./componentFixtures.js";

type OnAGlobal = {
  admin?: {
    components?: {
      elements?: { beforeDocumentControls?: { path: string; serverProps: unknown }[] };
      edit?: unknown;
      beforeListTable?: unknown;
    };
  };
};

const freshHeader = (): GlobalConfig => ({ slug: "header", fields: [] });

const slot = (extra: Partial<ComponentSlot> = {}): ComponentSlot => ({
  slot: "beforeDocumentControls",
  component: { path: "/components/Control" },
  right: RIGHT,
  ...extra,
});

const onGlobal = async (...slots: ComponentSlot[]) => {
  const header = freshHeader();
  const { config } = await bootComponents(
    slots.map((one) => component((ctx) => ctx.addSlot(one))),
    { globals: [header], host: { globals: [header] } }
  );
  const placed = (config.globals ?? []).find(({ slug }) => slug === "header") as OnAGlobal;
  return placed.admin?.components;
};

describe("a slot on a global", () => {
  it("is placed under `elements.beforeDocumentControls` when the contribution opts in", async () => {
    const components = await onGlobal(slot({ onGlobals: true }));

    expect(components?.elements?.beforeDocumentControls).toHaveLength(1);
    expect(components?.edit).toBeUndefined();
  });

  it("is not placed when a host-written contribution does not opt in", async () => {
    const components = await onGlobal(slot());

    expect(components?.elements?.beforeDocumentControls ?? []).toHaveLength(0);
    expect(components?.edit).toBeUndefined();
  });

  it("is not placed for the list slot, which a global has no counterpart of, even when it opts in", async () => {
    const components = await onGlobal(slot({ slot: "beforeListTable", onGlobals: true }));

    expect(components?.beforeListTable).toBeUndefined();
    expect(components?.elements?.beforeDocumentControls ?? []).toHaveLength(0);
  });

  it("is told the kind and the slug of the document it is placed on", async () => {
    const seen: { kind: string; slug: string }[] = [];
    await onGlobal(
      slot({
        onGlobals: true,
        props: (owner) => {
          seen.push(owner);
          return {};
        },
      })
    );

    expect(seen).toContainEqual({ kind: "global", slug: "header" });
    expect(seen).toContainEqual({ kind: "collection", slug: "posts" });
  });
});

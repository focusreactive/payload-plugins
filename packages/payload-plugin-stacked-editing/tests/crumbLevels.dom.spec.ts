import type { FormState } from "payload";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CrumbLevel } from "../src/lib/breadcrumbs";
import { createTranslate } from "../src/lib/labels";
import { resolveRowChain } from "../src/lib/resolveRowChain";
import { blocksMap, documentFields, getBlockType } from "./fixtures";

const form = vi.hoisted(() => ({ fields: {} as Record<string, { value: unknown }> }));

vi.mock("@payloadcms/ui", () => {
  const getFields = () => form.fields as unknown as FormState;
  const getEntityConfig = () => ({ labels: { singular: "Page" } });
  return {
    useConfig: () => ({ getEntityConfig }),
    useDocumentInfo: () => ({ collectionSlug: "pages" }),
    useDocumentTitle: () => ({ title: "Home" }),
    useForm: () => ({ getFields }),
  };
});

const { useCrumbLevels } = await import("../src/hooks/useCrumbLevels");

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const levels = resolveRowChain({
  blocksMap,
  fields: documentFields,
  getBlockType,
  permissions: true,
  rowPath: "layout.0",
}).levels;

const translate = createTranslate({ language: "en" });

describe("the crumbs of the open panels", () => {
  let root: Root;
  let crumbLevels: CrumbLevel[];

  const Probe = () => {
    ({ crumbLevels } = useCrumbLevels(levels, translate));
    return null;
  };

  const rendering = () =>
    act(async () => {
      root.render(createElement(Probe));
      await Promise.resolve();
    });

  beforeEach(async () => {
    form.fields = { "layout.0.blockName": { value: "Landing hero" } };
    root = createRoot(document.createElement("div"));
    await rendering();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
  });

  it("are titled by the row's value in the form", () => {
    expect(crumbLevels.map((level) => level.rowLabel)).toEqual(["Landing hero"]);
  });

  it("follow the value when it changes under the same open rows", async () => {
    form.fields = { "layout.0.blockName": { value: "Pricing hero" } };

    await rendering();

    expect(crumbLevels.map((level) => level.rowLabel)).toEqual(["Pricing hero"]);
  });
});

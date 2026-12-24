import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PanelStackContextValue } from "../src/components/PanelStackContext";
import { createTranslate } from "../src/lib/labels";
import { resolveRowChain } from "../src/lib/resolveRowChain";
import { blocksMap, documentFields, getBlockType } from "./fixtures";

type DrawerProps = { children?: ReactNode; className?: string; Header?: ReactNode; slug: string };

vi.mock("@payloadcms/ui", async () => {
  const modal = await import("@faceless-ui/modal");
  const react = await import("react");
  const Drawer = ({ children, className, Header, slug }: DrawerProps) =>
    modal.useModal().modalState[slug]?.isOpen
      ? react.createElement(
          modal.Modal,
          { className: [className, "drawer"].join(" "), closeOnBlur: false, slug },
          Header,
          children
        )
      : null;
  return { Drawer, RenderFields: () => null, XIcon: () => null, useModal: modal.useModal };
});

const { ModalContainer, ModalProvider } = await import("@faceless-ui/modal");
const { Panel } = await import("../src/components/Panel");
const { PanelStackContext } = await import("../src/components/PanelStackContext");

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const TRANSITION_MS = 250;
const PHASES_OF_OPENING = 3;

const levels = resolveRowChain({
  blocksMap,
  fields: documentFields,
  getBlockType,
  permissions: true,
  rowPath: "layout.0",
}).levels;

const panelStack = (confined: boolean): PanelStackContextValue => ({
  confined,
  crumbLevels: [{ fieldLabel: "Layout", rowLabel: "Hero", rowPath: "layout.0" }],
  documentTitle: "Home",
  keepPanels: () => undefined,
  levels,
  mode: "panel",
  ownerId: "owner",
  translate: createTranslate({ language: "en" }),
});

describe("an open panel when Live Preview is switched", () => {
  let root: Root;
  let host: HTMLElement;

  const settling = async () => {
    for (let phase = 0; phase < PHASES_OF_OPENING; phase += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(TRANSITION_MS * 2);
      });
    }
  };

  const rendering = async (confined: boolean) => {
    await act(async () => {
      root.render(
        createElement(
          ModalProvider,
          { classPrefix: "payload", transTime: TRANSITION_MS },
          createElement(
            PanelStackContext,
            { value: panelStack(confined) },
            createElement(Panel, { depth: 0 })
          ),
          createElement(ModalContainer)
        )
      );
    });
    await settling();
  };

  const visibilityOfThePanel = () => {
    const panel = document.querySelector<HTMLElement>(".stacked-editing__drawer");
    return panel ? getComputedStyle(panel).visibility : "absent";
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        disconnect = () => undefined;
        observe = () => undefined;
      }
    );
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await rendering(false);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    await settling();
    host.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("is visible once it has opened", () => {
    expect(visibilityOfThePanel()).toBe("visible");
  });

  it("stays visible when Live Preview opens beside the editor", async () => {
    await rendering(true);

    expect(visibilityOfThePanel()).toBe("visible");
  });

  it("stays visible when Live Preview closes again", async () => {
    await rendering(true);
    await rendering(false);

    expect(visibilityOfThePanel()).toBe("visible");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createOpeningLoader,
  DATA_VE_OPENING_ATTR,
  OPENING_LOADER_DELAY_MS,
} from "../../src/client/inlineEditing/openingLoader";

describe("the opening loader", () => {
  const shown = () => document.querySelectorAll(`[${DATA_VE_OPENING_ATTR}]`);

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows after the delay and goes with its own stop", () => {
    const loader = createOpeningLoader(document);
    const stop = loader.start(document.body);

    vi.advanceTimersByTime(OPENING_LOADER_DELAY_MS);
    expect(shown()).toHaveLength(1);

    stop();
    expect(shown()).toHaveLength(0);
  });

  it("never shows when stopped within the delay", () => {
    const loader = createOpeningLoader(document);

    loader.start(document.body)();
    vi.advanceTimersByTime(OPENING_LOADER_DELAY_MS);

    expect(shown()).toHaveLength(0);
  });

  it("keeps the loader of a second start when the first one stops", () => {
    const loader = createOpeningLoader(document);
    const stopFirst = loader.start(document.body);
    vi.advanceTimersByTime(OPENING_LOADER_DELAY_MS);
    const stopSecond = loader.start(document.body);
    vi.advanceTimersByTime(OPENING_LOADER_DELAY_MS);

    stopFirst();
    expect(shown()).toHaveLength(1);

    stopSecond();
    expect(shown()).toHaveLength(0);
  });
});

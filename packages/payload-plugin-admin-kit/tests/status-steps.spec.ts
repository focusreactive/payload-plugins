// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const setValue = vi.hoisted(() => vi.fn());

vi.mock("@payloadcms/ui", () => ({
  FieldError: () => null,
  useConfig: () => ({
    getEntityConfig: () => ({
      fields: [
        { name: "reference", type: "text", label: "Reference" },
        { name: "createdAt", type: "date", label: "Created At" },
      ],
    }),
  }),
  useDocumentInfo: () => ({
    collectionSlug: "quotes",
    savedDocumentData: { reference: "Q-2026-0191", createdAt: "2026-12-01T17:34:00.000Z" },
  }),
  useField: () => ({ value: "new", setValue, showError: false }),
  useTranslation: () => ({
    i18n: { language: "en", fallbackLanguage: "en", t: (key: string) => key },
    t: (key: string) => key,
  }),
}));

const { StatusSteps } = await import("../src/list/StatusSteps");

const statusField = {
  name: "status",
  type: "select",
  label: "Request status",
  options: [
    { label: "New", value: "new" },
    { label: "In progress", value: "inProgress" },
    { label: { en: "Quoted" }, value: "quoted" },
  ],
};

const element = createElement(StatusSteps, {
  field: statusField,
  path: "status",
  dates: ["reference", "createdAt"],
} as never);

const show = () => render(element);

const steps = () =>
  screen.getAllByRole<HTMLInputElement>("radio").map(({ value, checked }) => [value, checked]);

afterEach(() => {
  cleanup();
  setValue.mockClear();
});

describe("status steps", () => {
  it("checks the step holding the select's value and shows the listed dates", () => {
    const { container } = show();

    expect(steps()).toEqual([
      ["new", true],
      ["inProgress", false],
      ["quoted", false],
    ]);
    expect(container.textContent).toContain("Request status");
    expect(container.textContent).toContain("Q-2026-0191");
    expect(container.textContent).toMatch(/Dec 1, 2026/u);
  });

  it("shows a date in the viewer's time zone, without hydration errors", async () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    const container = document.createElement("div");
    container.innerHTML = renderToString(element);
    const received = () => container.querySelectorAll("dd")[1]?.textContent;
    expect(received()).toBe("\u00A0");

    const onRecoverableError = vi.fn();
    const root = await act(async () => hydrateRoot(container, element, { onRecoverableError }));
    expect(received()).toMatch(/^Dec 2, 2026, 02:34\sAM$/u);
    expect(onRecoverableError).not.toHaveBeenCalled();

    await act(async () => root.unmount());
    vi.unstubAllEnvs();
  });

  it("writes the picked step back to the select", () => {
    show();

    fireEvent.click(screen.getByRole("radio", { name: "Quoted" }));

    expect(setValue).toHaveBeenCalledWith("quoted");
  });
});

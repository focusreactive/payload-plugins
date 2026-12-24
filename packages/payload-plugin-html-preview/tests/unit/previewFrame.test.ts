// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { previewFrame, sandboxFrame, showRender, showSaved } from "../../src/lib/previewFrame";

const frame = () => {
  const found = previewFrame();
  if (!found) {
    throw new Error("no preview frame");
  }
  return found;
};

beforeEach(() => {
  document.body.innerHTML =
    '<iframe id="live-preview-iframe" src="/api/html-preview/page/pages/1"></iframe>';
});

describe("the admin's preview frame", () => {
  it("is sandboxed with scripts and without the CMS origin", () => {
    sandboxFrame(frame());
    const tokens = frame().getAttribute("sandbox")?.split(/\s+/u);
    expect(tokens).toEqual(["allow-scripts"]);
    expect(tokens).not.toContain("allow-same-origin");
  });

  it("shows an unsaved render only inside the sandbox", () => {
    const iframe = frame();
    const seen: (string | null)[] = [];
    const setAttribute = iframe.setAttribute.bind(iframe);
    iframe.setAttribute = (name, value) => {
      setAttribute(name, value);
      seen.push(name);
    };
    Object.defineProperty(iframe, "srcdoc", {
      get: () => iframe.getAttribute("srcdoc") ?? "",
      set(value: string) {
        seen.push(`srcdoc while sandbox=${iframe.getAttribute("sandbox")}`);
        setAttribute("srcdoc", value);
      },
    });
    showRender(iframe, "<p>draft</p>");
    expect(seen).toEqual(["sandbox", "srcdoc while sandbox=allow-scripts"]);
    expect(iframe.getAttribute("srcdoc")).toBe("<p>draft</p>");
  });

  it("goes back to the saved page once the form is saved", () => {
    showRender(frame(), "<p>draft</p>");
    showSaved(frame());
    expect(frame().hasAttribute("srcdoc")).toBe(false);
    expect(frame().getAttribute("sandbox")).toBe("allow-scripts");
  });
});

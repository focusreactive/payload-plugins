import { describe, expect, it } from "vitest";

import { injectPreview } from "../../src/lib/injectPreview";

const page = "<html><head><title>t</title></head><header>h</header><body><p>x</p></body></html>";

describe("injectPreview", () => {
  it("adds the base and the frame script with the scroll to restore", () => {
    const html = injectPreview(page, {
      base: 'https://cms.test/api/html-preview/asset/t/"x"/',
      api: "/api",
      scrollOffset: ".header",
      scrollY: 120,
    });
    expect(html).toContain(
      '<head>\n<base href="https://cms.test/api/html-preview/asset/t/&quot;x&quot;/">'
    );
    expect(html).toContain("<header>h</header>");
    expect(html).toContain('src="/api/html-preview/frame/click-to-edit.js"');
    expect(html).toContain('data-scroll-offset=".header" data-scroll-y="120"');
    expect(html).not.toContain("unsaved-edits");
  });

  it("leaves out the scroll of a saved page", () => {
    expect(injectPreview(page, { base: "/b/", api: "/api" })).not.toContain("data-scroll-y");
  });
});
